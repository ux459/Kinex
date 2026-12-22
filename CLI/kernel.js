import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHooks } from "./hooks.js";
import { createLogger } from "./logger.js";
import { readFileSync } from "node:fs";
import { KinexError } from "./errors.js";
import { findSiteDir, loadSiteConfig } from "./site.js";
import { decorateHeadings } from "./headings.js";
import { officialPlugins } from "./plugins/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const packageRoot = path.resolve(here, "..");

/** The engine version themes declare compatibility against. */
export const engineVersion = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

async function discoverSitePlugins(pluginsDir, logger) {
  if (!existsSync(pluginsDir)) return [];
  const entries = await fs.readdir(pluginsDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const result = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = path.join(pluginsDir, entry.name);
    const manifestFile = path.join(dir, "plugin.json");
    if (!existsSync(manifestFile)) {
      logger.warn(`Ignoring plugins/${entry.name}: no plugin.json found.`);
      continue;
    }
    let manifest;
    try {
      manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
    } catch (error) {
      throw new KinexError(
        `Invalid plugins/${entry.name}/plugin.json: ${error.message}`,
      );
    }
    if (typeof manifest.id !== "string" || !PLUGIN_ID_RE.test(manifest.id)) {
      throw new KinexError(
        `plugins/${entry.name}/plugin.json: "id" must be a lowercase alphanumeric string (hyphens allowed).`,
      );
    }
    if (typeof manifest.contract !== "string" || !manifest.contract.trim()) {
      throw new KinexError(
        `plugins/${entry.name}/plugin.json: "contract" is required.`,
      );
    }
    const entryName = manifest.entry || "index.js";
    const entryPath = path.resolve(dir, entryName);
    if (!entryPath.startsWith(dir + path.sep)) {
      throw new KinexError(
        `plugins/${entry.name}/plugin.json: "entry" must stay inside the plugin directory.`,
      );
    }
    if (!existsSync(entryPath)) {
      throw new KinexError(
        `plugins/${entry.name}/plugin.json: entry "${entryName}" does not exist.`,
      );
    }
    let module;
    try {
      module = await import(pathToFileURL(entryPath).href);
    } catch (error) {
      throw new KinexError(
        `Failed to load site plugin "${manifest.id}" (${entryPath}): ${error.message}`,
      );
    }
    const exported = module.default;
    let apply;
    if (typeof exported === "function") {
      apply = exported;
    } else if (exported && typeof exported.apply === "function") {
      apply = exported.apply.bind(exported);
    } else {
      throw new KinexError(
        `Site plugin "${manifest.id}" must default-export an apply(ctx) function.`,
      );
    }
    result.push({
      id: manifest.id,
      name: manifest.name || manifest.id,
      contract: manifest.contract,
      source: "site",
      dependsOn: Array.isArray(manifest.dependsOn) ? manifest.dependsOn : [],
      apply,
    });
  }
  return result;
}

function sortByDependencies(defs) {
  const byId = new Map(defs.map((def) => [def.id, def]));
  const state = new Map();
  const result = [];
  const visit = (def, stack) => {
    const current = state.get(def.id);
    if (current === 2) return;
    if (current === 1) {
      throw new KinexError(
        `Plugin dependency cycle: ${[...stack, def.id].join(" -> ")}`,
      );
    }
    state.set(def.id, 1);
    for (const dependency of def.dependsOn || []) {
      const target = byId.get(dependency);
      if (!target) {
        throw new KinexError(
          `Plugin "${def.id}" depends on unknown plugin "${dependency}".`,
        );
      }
      visit(target, [...stack, def.id]);
    }
    state.set(def.id, 2);
    result.push(def);
  };
  for (const def of defs) visit(def, []);
  return result;
}

function comparePosts(a, b) {
  const da = String(a.frontmatter?.date ?? "");
  const db = String(b.frontmatter?.date ?? "");
  if (da !== db) return da < db ? 1 : -1;
  return a.slug.localeCompare(b.slug);
}

function formatDate(value) {
  if (value === undefined || value === null || value === "") return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

export async function createKernel({ cwd = process.cwd() } = {}) {
  const siteDir = await findSiteDir(cwd);
  const config = await loadSiteConfig(siteDir);
  const logger = createLogger();
  const hooks = createHooks();

  const paths = {
    root: siteDir,
    content: path.join(siteDir, "content"),
    themes: path.join(siteDir, "themes"),
    plugins: path.join(siteDir, "plugins"),
    public: path.join(siteDir, "public"),
    dist: path.join(siteDir, "dist"),
  };

  const plugins = new Map();
  const registry = [];
  const contracts = new Map();
  const commands = new Map();

  const kernel = {
    version: engineVersion,
    siteDir,
    config,
    logger,
    hooks,
    paths,
    packageRoot,
    plugins,
    registry,
    contracts,
    commands,

    hasContract(name) {
      return contracts.has(name);
    },

    resolve(contract) {
      const entry = contracts.get(contract);
      if (!entry) {
        throw new KinexError(
          `No plugin provides the "${contract}" contract. Enable a plugin that provides it in site.json.`,
        );
      }
      return entry.impl;
    },

    pluginOptions(id) {
      const record = registry.find((item) => item.id === id);
      return record ? record.options : {};
    },

    /**
     * Render every page in memory without touching dist/. Shared by build()
     * and check() so both use exactly the same pipeline.
     */
    async render() {
      return renderSite();
    },

    async check() {
      const { rendered, entries } = await renderSite();
      const findings = [];
      const validators = [];
      if (kernel.hasContract("check")) {
        const validator = kernel.resolve("check");
        validators.push(validator.name || "check");
        const result = await validator.validate({
          kernel,
          pages: rendered,
          entries,
        });
        if (Array.isArray(result)) findings.push(...result);
        else if (result && Array.isArray(result.findings)) {
          findings.push(...result.findings);
        }
      }
      return { pages: rendered, entries, findings, validators };
    },

    async build() {
      const startTime = Date.now();
      const distDir = paths.dist;

      // Re-read site.json so edits made while the process is running (the
      // admin UI writes settings here) are picked up without a restart.
      try {
        Object.assign(config, await loadSiteConfig(siteDir));
      } catch {
        /* keep the config loaded at startup if the file is briefly invalid */
      }

      // Re-resolve theme settings against the fresh config.
      if (contracts.has("theme")) {
        const theme = contracts.get("theme").impl;
        if (typeof theme.refresh === "function") await theme.refresh();
      }

      await hooks.run("build:start", { kernel });
      const { rendered, entries } = await renderSite();
      await fs.rm(distDir, { recursive: true, force: true });
      await fs.mkdir(distDir, { recursive: true });

      const writePayload = await hooks.run("build:beforeWrite", {
        kernel,
        distDir,
        pages: rendered,
        entries,
      });
      const pagesToWrite = Array.isArray(writePayload.pages)
        ? writePayload.pages
        : rendered;

      for (const page of pagesToWrite) {
        const target = path.join(distDir, page.outPath);
        if (!target.startsWith(distDir + path.sep)) {
          throw new KinexError(`Refusing to write outside dist/: ${page.outPath}`);
        }
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, page.html);
      }

      await hooks.run("build:afterWrite", {
        kernel,
        distDir,
        pages: pagesToWrite,
        entries,
      });

      const durationMs = Date.now() - startTime;
      await hooks.run("build:done", {
        kernel,
        distDir,
        pages: pagesToWrite,
        entries,
        durationMs,
      });

      return { pages: pagesToWrite, distDir, entries, durationMs };
    },
  };

  async function renderSite() {
      const contentSource = kernel.resolve("content-source");
      const markdown = kernel.resolve("markdown");
      const theme = kernel.resolve("theme");

      const entries = await contentSource.load({
        kernel,
        siteDir,
        contentDir: paths.content,
      });
      for (let index = 0; index < entries.length; index += 1) {
        entries[index] = await hooks.run("content:transform", entries[index]);
      }
      for (const entry of entries) {
        if (typeof entry.body !== "string") entry.body = entry.raw ?? "";
        entry.html = await markdown.render(entry.body, { file: entry.file });
        const decorated = decorateHeadings(entry.html);
        entry.html = decorated.html;
        entry.headings = decorated.headings;
        if (!entry.url) {
          entry.url =
            entry.kind === "post" ? `/posts/${entry.slug}/` : `/${entry.slug}/`;
        }
      }

      const i18n = config.i18n || null;
      const localeDefs = i18n
        ? i18n.locales
        : [
            {
              code: config.language || "en",
              label: config.language || "en",
              lang: config.language || "en",
              prefix: "",
            },
          ];
      const defaultLocaleCode = i18n ? i18n.defaultLocale : localeDefs[0].code;
      const localeByCode = new Map(
        localeDefs.map((locale) => [locale.code, locale]),
      );
      for (const entry of entries) {
        if (!entry.locale) entry.locale = defaultLocaleCode;
        if (!localeByCode.has(entry.locale)) {
          throw new KinexError(
            `Content entry "${entry.rel}" uses locale "${entry.locale}", which is not listed in i18n.locales.`,
          );
        }
      }

      const published = entries.filter(
        (entry) => entry.frontmatter?.draft !== true,
      );
      const entriesByLocale = new Map(
        localeDefs.map((locale) => [locale.code, []]),
      );
      for (const entry of published) {
        entriesByLocale.get(entry.locale).push(entry);
      }

      const helpers = {
        url: (value = "") => "/" + String(value).replace(/^\/+/, ""),
        asset: (value = "") => "/assets/" + String(value).replace(/^\/+/, ""),
      };
      const publicLocales = localeDefs.map((locale) => ({
        code: locale.code,
        label: locale.label,
        lang: locale.lang,
        prefix: locale.prefix,
        isDefault: locale.code === defaultLocaleCode,
      }));

      const localizeUrl = (value, prefix) => {
        if (!prefix || typeof value !== "string") return value;
        if (
          value.startsWith("#") ||
          value.startsWith("//") ||
          /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value) ||
          !value.startsWith("/")
        ) {
          return value;
        }
        return prefix + value;
      };

      /**
       * Localize the configured menu into the shape templates consume:
       * `{ label, url, description, group, groupLabel, icon, index, children }`.
       * Localized text falls back to the default label, and items without the
       * optional fields stay exactly `{ label, url }`.
       */
      const buildMenu = (locale) => {
        const localized = (value) =>
          value?.labels?.[locale.code] ?? value?.label ?? "";
        const localizedText = (item, field) =>
          item?.[`${field}s`]?.[locale.code] ?? item?.[field] ?? "";
        return (config.menu || []).map((item, index) => {
          const entry = {
            label: localized(item),
            url: localizeUrl(item.url, locale.prefix),
          };
          const description = localizedText(item, "description");
          if (description) entry.description = description;
          if (item.icon) entry.icon = item.icon;
          if (item.group) {
            entry.group = item.group;
            const groupLabel = item.groups?.[locale.code] || item.group;
            if (groupLabel) entry.groupLabel = groupLabel;
          }
          entry.index = index;
          if (Array.isArray(item.children)) {
            entry.children = item.children.map((child) => {
              const node = {
                label: child.labels?.[locale.code] || child.label,
                url: localizeUrl(child.url, locale.prefix),
              };
              const childDescription = localizedText(child, "description");
              if (childDescription) node.description = childDescription;
              return node;
            });
          }
          return entry;
        });
      };

      /**
       * Mark the menu entry that owns the current URL. A page inside a section
       * (for example `/posts/the-cache-stampede/` under `/posts/`) marks the
       * section item as the trail, while only an exact match is `current`.
       */
      const activateMenu = (menu, currentUrl) => {
        const normalize = (value) => String(value || "").replace(/\/+$/, "") || "/";
        const here = normalize(currentUrl);
        return (menu || []).map((item) => {
          const target = normalize(item.url);
          const next = {
            ...item,
            current: target === here,
            trail: target === here || (target !== "/" && here.startsWith(`${target}/`)),
            children: Array.isArray(item.children)
              ? item.children.map((child) => ({
                  ...child,
                  current: normalize(child.url) === here,
                }))
              : undefined,
          };
          if (!next.children) delete next.children;
          return next;
        });
      };

      const summarize = (entry) => ({
        slug: entry.slug,
        title: entry.frontmatter?.title || entry.slug,
        url: entry.url,
        date: formatDate(entry.frontmatter?.date),
        summary: entry.frontmatter?.summary || "",
        tags: Array.isArray(entry.frontmatter?.tags)
          ? entry.frontmatter.tags
          : [],
        kind: entry.kind,
        eyebrow: entry.frontmatter?.eyebrow || "",
      });
      const fullPage = (entry) => ({
        ...summarize(entry),
        content: entry.html,
        headings: entry.headings || [],
        description: entry.frontmatter?.description || entry.frontmatter?.summary || "",
      });

      const routeMaps = new Map();
      const localeBuilds = localeDefs.map((locale) => {
        const localeEntries = entriesByLocale.get(locale.code) || [];
        const posts = localeEntries
          .filter((entry) => entry.kind === "post")
          .sort(comparePosts);
        const pages = localeEntries
          .filter((entry) => entry.kind === "page")
          .sort((a, b) => a.rel.localeCompare(b.rel));
        const localeSettings = { ...theme.settings };
        for (const [key, value] of Object.entries(locale.settings || {})) {
          if (key in localeSettings) {
            localeSettings[key] = value;
          } else {
            logger.warn(
              `site.json i18n locale "${locale.code}" settings.${key} is not declared by theme "${theme.id}" and is ignored.`,
            );
          }
        }
        const publicLocale = publicLocales.find(
          (candidate) => candidate.code === locale.code,
        );
        const siteCtx = {
          title: locale.title || config.title,
          description: locale.description ?? config.description,
          language: locale.lang,
          url: config.url,
          menu: buildMenu(locale),
          settings: localeSettings,
          year: new Date().getFullYear(),
          locale: publicLocale,
        };
        const baseData = {
          site: siteCtx,
          menu: siteCtx.menu,
          theme: { id: theme.id, name: theme.name, tokensUrl: theme.tokensUrl },
          settings: localeSettings,
          tokens: theme.tokens,
          helpers,
          locale: publicLocale,
          locales: publicLocales,
        };
        const routeMap = {
          home: `${locale.prefix}/`,
          archive: `${locale.prefix}/posts/`,
          "404": `${locale.prefix}/404.html`,
        };
        for (const post of posts) routeMap[`post:${post.slug}`] = post.url;
        for (const page of pages) routeMap[`page:${page.slug}`] = page.url;
        routeMaps.set(locale.code, routeMap);
        return {
          locale,
          publicLocale,
          posts,
          pages,
          postSummaries: posts.map(summarize),
          siteCtx,
          baseData,
          routeMap,
          outBase: locale.prefix ? `${locale.prefix.slice(1)}/` : "",
        };
      });

      const alternatesFor = (key, currentCode) =>
        localeDefs.map((locale) => {
          const routes = routeMaps.get(locale.code);
          return {
            code: locale.code,
            label: locale.label,
            lang: locale.lang,
            prefix: locale.prefix,
            url: routes[key] || routes.home,
            isDefault: locale.code === defaultLocaleCode,
            current: locale.code === currentCode,
          };
        });

      const specs = [];
      for (const build of localeBuilds) {
        const {
          locale,
          publicLocale,
          posts,
          pages,
          postSummaries,
          siteCtx,
          baseData,
          routeMap,
          outBase,
        } = build;
        const messages = locale.messages || {};
        specs.push({
          layout: "index",
          outPath: `${outBase}index.html`,
          page: {
            title: "",
            url: routeMap.home,
            description: siteCtx.description,
            layout: "index",
            kind: "home",
            isHome: true,
            locale: publicLocale,
            alternates: alternatesFor("home", locale.code),
          },
          posts: postSummaries,
          baseData,
        });
        specs.push({
          layout: "archive",
          outPath: `${outBase}posts/index.html`,
          page: {
            title: messages.archiveTitle || "Posts",
            url: routeMap.archive,
            description:
              messages.archiveDescription || `All posts on ${siteCtx.title}`,
            layout: "archive",
            kind: "archive",
            isHome: false,
            locale: publicLocale,
            alternates: alternatesFor("archive", locale.code),
          },
          posts: postSummaries,
          baseData,
        });
        for (const post of posts) {
          specs.push({
            layout: "post",
            outPath: `${post.url.replace(/^\//, "")}index.html`,
            page: {
              ...fullPage(post),
              layout: "post",
              isHome: false,
              locale: publicLocale,
              alternates: alternatesFor(`post:${post.slug}`, locale.code),
            },
            posts: postSummaries,
            baseData,
          });
        }
        for (const page of pages) {
          specs.push({
            layout: "page",
            outPath: `${page.url.replace(/^\//, "")}index.html`,
            page: {
              ...fullPage(page),
              layout: "page",
              isHome: false,
              locale: publicLocale,
              alternates: alternatesFor(`page:${page.slug}`, locale.code),
            },
            posts: postSummaries,
            baseData,
          });
        }
        specs.push({
          layout: "404",
          outPath: `${outBase}404.html`,
          page: {
            title: messages.notFoundTitle || "Page not found",
            url: routeMap["404"],
            description: "",
            layout: "404",
            kind: "404",
            isHome: false,
            locale: publicLocale,
            alternates: alternatesFor("404", locale.code),
          },
          posts: [],
          baseData,
        });
      }

      const rendered = [];
      for (const spec of specs) {
        const menu = activateMenu(spec.baseData.menu, spec.page.url);
        const payload = await hooks.run("render:page", {
          layout: spec.layout,
          outPath: spec.outPath,
          data: {
            ...spec.baseData,
            site: { ...spec.baseData.site, menu },
            menu,
            page: spec.page,
            posts: spec.posts,
          },
          html: undefined,
        });
        if (typeof payload.html !== "string") {
          throw new KinexError(
            `No plugin rendered the "${spec.layout}" layout for ${spec.outPath}. Is a theme plugin enabled?`,
          );
        }
        rendered.push({
          outPath: spec.outPath,
          layout: spec.layout,
          html: payload.html,
        });
      }
      return { rendered, entries };
  }

  // ---------------------------------------------------------------------
  // Resolve plugin roster
  // ---------------------------------------------------------------------
  const sitePlugins = await discoverSitePlugins(paths.plugins, logger);
  // site.json may switch site plugins off without deleting their folder.
  const disabledPlugins = new Set(config.disabledPlugins || []);
  const enabledSitePlugins = sitePlugins.filter((plugin) => {
    if (!disabledPlugins.has(plugin.id)) return true;
    logger.info(`Plugin "${plugin.id}" is disabled by site.json.`);
    return false;
  });
  const defs = [...officialPlugins, ...enabledSitePlugins];

  const seenIds = new Set();
  for (const def of defs) {
    if (seenIds.has(def.id)) {
      throw new KinexError(
        `Duplicate plugin id "${def.id}". Official and site plugins must use unique ids.`,
      );
    }
    seenIds.add(def.id);
  }

  const pluginSettings = config.plugins || {};
  for (const id of Object.keys(pluginSettings)) {
    if (!seenIds.has(id)) {
      throw new KinexError(
        `Unknown plugin "${id}" in site.json. Known plugins: ${[...seenIds].join(", ")}.`,
      );
    }
  }

  const sortedDefs = sortByDependencies(defs);

  for (const def of sortedDefs) {
    const setting = pluginSettings[def.id];
    const enabled = setting !== false;
    const options =
      setting && typeof setting === "object" && !Array.isArray(setting)
        ? setting
        : {};
    const record = {
      id: def.id,
      name: def.name || def.id,
      contract: def.contract || null,
      source: def.source || "official",
      options,
      enabled,
      applied: false,
    };
    registry.push(record);
    if (!enabled) continue;

    const ctx = {
      kernel,
      pluginId: def.id,
      options: record.options,
      siteDir,
      config,
      paths,
      logger,
      hooks,
      provide(contract, impl) {
        const existing = contracts.get(contract);
        if (existing) {
          throw new KinexError(
            `Contract "${contract}" is provided by both "${existing.pluginId}" and "${def.id}". Disable one of them in site.json.`,
          );
        }
        contracts.set(contract, { pluginId: def.id, impl });
      },
      resolve(contract) {
        return kernel.resolve(contract);
      },
      command(definition) {
        if (!definition || typeof definition.name !== "string" || !definition.name) {
          throw new KinexError(`Plugin "${def.id}" registered a command without a name.`);
        }
        const existing = commands.get(definition.name);
        if (existing) {
          throw new KinexError(
            `Command "${definition.name}" is already registered by plugin "${existing.pluginId}".`,
          );
        }
        commands.set(definition.name, { ...definition, pluginId: def.id });
      },
    };

    try {
      await def.apply(ctx);
    } catch (error) {
      if (error instanceof KinexError) throw error;
      throw new KinexError(
        `Plugin "${def.id}" failed to start: ${error.message}`,
        { cause: error },
      );
    }
    record.applied = true;
    plugins.set(def.id, record);
  }

  await hooks.run("plugins:ready", { kernel });

  return kernel;
}
