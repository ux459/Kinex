import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KinexError } from "../errors.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const builtinThemesDir = path.resolve(here, "../../themes");
const REQUIRED_LAYOUTS = ["base", "index", "archive", "post", "page", "404"];

export function parseCssTokens(css) {
  const tokens = {};
  for (const match of css.matchAll(/--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

async function readJson(file, label) {
  let text;
  try {
    text = await fs.readFile(file, "utf8");
  } catch (error) {
    throw new KinexError(`Cannot read ${label} (${file}): ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new KinexError(`Invalid JSON in ${label} (${file}): ${error.message}`);
  }
}

export function validateThemeManifest(manifest, label) {
  if (manifest === null || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new KinexError(`${label} must contain a JSON object.`);
  }
  if (typeof manifest.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(manifest.id)) {
    throw new KinexError(
      `${label}: "id" must be a lowercase alphanumeric string (hyphens allowed).`,
    );
  }
  if (typeof manifest.name !== "string" || !manifest.name.trim()) {
    throw new KinexError(`${label}: "name" must be a non-empty string.`);
  }
  if (typeof manifest.version !== "string" || !manifest.version.trim()) {
    throw new KinexError(`${label}: "version" must be a non-empty string.`);
  }
  if (
    manifest.settings !== undefined &&
    (manifest.settings === null ||
      typeof manifest.settings !== "object" ||
      Array.isArray(manifest.settings))
  ) {
    throw new KinexError(`${label}: "settings" must be an object.`);
  }

  for (const [key, definition] of Object.entries(manifest.settings || {})) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)) {
      throw new KinexError(
        `${label}: settings key "${key}" must start with a letter and use only letters, digits, "_" or "-".`,
      );
    }
    // A bare value is accepted and treated as the default, but a declared
    // type must be one we can actually validate.
    if (definition !== null && typeof definition === "object" && !Array.isArray(definition)) {
      if ("type" in definition && !SETTING_TYPES.has(definition.type)) {
        throw new KinexError(
          `${label}: settings.${key}.type "${definition.type}" is not one of ${[...SETTING_TYPES].join(", ")}.`,
        );
      }
      if ("default" in definition && definition.type) {
        const problem = settingProblem(definition, definition.default);
        if (problem) {
          throw new KinexError(`${label}: settings.${key}.default ${problem}`);
        }
      }
    }
  }

  if (manifest.engine !== undefined && typeof manifest.engine !== "string") {
    throw new KinexError(`${label}: "engine" must be a semver range string.`);
  }
}

const SETTING_TYPES = new Set(["text", "color", "number", "boolean", "url"]);

/** Returns a human-readable problem, or null when the value is valid. */
export function settingProblem(definition, value) {
  if (value === undefined) return null;
  switch (definition.type) {
    case "text":
      if (typeof value !== "string") return "must be a string.";
      if (typeof definition.maxLength === "number" && value.length > definition.maxLength) {
        return `must be at most ${definition.maxLength} characters.`;
      }
      return null;
    case "color":
      if (typeof value !== "string") return "must be a string.";
      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
        return "must be a hex colour such as #FF3B1F.";
      }
      return null;
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return "must be a number.";
      if (typeof definition.min === "number" && value < definition.min) {
        return `must be at least ${definition.min}.`;
      }
      if (typeof definition.max === "number" && value > definition.max) {
        return `must be at most ${definition.max}.`;
      }
      return null;
    }
    case "boolean":
      if (typeof value !== "boolean") return "must be true or false.";
      return null;
    case "url":
      if (typeof value !== "string") return "must be a string.";
      if (value !== "" && !/^\/(?!\/)|^https?:\/\//.test(value)) {
        return "must be a site-absolute path (/like-this) or an http(s) URL.";
      }
      return null;
    default:
      return null;
  }
}

/**
 * Compares a theme's declared engine range against the running engine.
 * Supports the shapes themes actually use: "0.1.3", "^0.1.3", ">=0.1.0",
 * and combinations like ">=0.1.0 <0.3.0".
 */
export function engineSatisfies(range, version) {
  if (!range) return true;
  const parse = (text) => {
    const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(text).trim().replace(/^[v=]+/, ""));
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
  };
  const current = parse(version);
  if (!current) return true;
  const compare = (a, b) => {
    for (let i = 0; i < 3; i += 1) {
      if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    }
    return 0;
  };

  return String(range)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .every((clause) => {
      if (clause === "*" || clause === "latest") return true;
      const caret = clause.startsWith("^");
      const tilde = clause.startsWith("~");
      const operator = /^(>=|<=|>|<|=)/.exec(clause)?.[1] || "";
      const target = parse(clause.replace(/^(\^|~|>=|<=|>|<|=)/, ""));
      if (!target) return true; // an unparsable clause is not a reason to block
      if (caret) {
        // ^0.1.3 allows 0.1.x only while the major is 0.
        if (current[0] !== target[0]) return false;
        if (target[0] === 0 && current[1] !== target[1]) return false;
        return compare(current, target) >= 0;
      }
      if (tilde) {
        return current[0] === target[0] && current[1] === target[1] && compare(current, target) >= 0;
      }
      const cmp = compare(current, target);
      switch (operator) {
        case ">=":
          return cmp >= 0;
        case "<=":
          return cmp <= 0;
        case ">":
          return cmp > 0;
        case "<":
          return cmp < 0;
        default:
          return cmp === 0;
      }
    });
}

async function resolveThemeDir(ctx, themeId) {
  if (typeof themeId !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(themeId)) {
    throw new KinexError(
      `Theme "${themeId}" is not a valid theme id. Use lowercase letters, digits, and hyphens.`,
    );
  }
  const installedDir = path.join(ctx.paths.themes, themeId);
  const installedManifest = path.join(installedDir, "theme.json");
  if (existsSync(installedManifest)) {
    return { dir: installedDir, manifestFile: installedManifest, builtin: false };
  }
  const builtinDir = path.join(builtinThemesDir, themeId);
  if (existsSync(path.join(builtinDir, "theme.json"))) {
    return {
      dir: builtinDir,
      manifestFile: path.join(builtinDir, "theme.json"),
      builtin: true,
    };
  }
  throw new KinexError(
    `Theme "${themeId}" is not installed or built in. Expected ${installedManifest}. Run \`kinex theme add <path>\` or \`kinex theme list\`.`,
  );
}

export default {
  id: "theme-default",
  name: "Theme loader and renderer",
  contract: "theme",
  dependsOn: ["template-liquid", "design-default"],
  async apply(ctx) {
    const themeId = ctx.config.theme || "default";
    const { dir: themeDir, manifestFile, builtin } = await resolveThemeDir(
      ctx,
      themeId,
    );
    const manifest = await readJson(manifestFile, `theme "${themeId}" manifest`);
    validateThemeManifest(manifest, `Theme "${themeId}" manifest`);
    if (manifest.id !== themeId) {
      throw new KinexError(
        `Theme manifest id "${manifest.id}" does not match its directory name "${themeId}".`,
      );
    }

    for (const layout of REQUIRED_LAYOUTS) {
      const layoutFile = path.join(themeDir, "layouts", `${layout}.html`);
      if (!existsSync(layoutFile)) {
        throw new KinexError(
          `Theme "${themeId}" is missing required layout layouts/${layout}.html.`,
        );
      }
    }

    if (manifest.engine) {
      const engineVersion = ctx.kernel.version;
      if (!engineSatisfies(manifest.engine, engineVersion)) {
        throw new KinexError(
          `Theme "${themeId}" requires engine ${manifest.engine} but this is ${engineVersion}. ` +
            `Upgrade Kinex, or install a theme version that supports it.`,
        );
      }
    }

    /**
     * Resolves settings from the theme defaults plus site.json. Called on
     * every read so that editing site.json (from the admin UI, say) takes
     * effect on the next build without restarting the process.
     */
    const resolveSettings = async (config) => {
      const merged = {};
      for (const [key, definition] of Object.entries(manifest.settings || {})) {
        if (
          definition !== null &&
          typeof definition === "object" &&
          !Array.isArray(definition) &&
          "default" in definition
        ) {
          merged[key] = definition.default;
        } else {
          merged[key] = definition;
        }
      }
      for (const [key, value] of Object.entries(config.settings || {})) {
        if (key in merged) {
          const definition = manifest.settings?.[key];
          if (definition && typeof definition === "object") {
            const problem = settingProblem(definition, value);
            if (problem) {
              throw new KinexError(
                `site.json settings.${key} ${problem} (declared by theme "${themeId}" as ${definition.type}).`,
              );
            }
          }
          merged[key] = value;
        } else {
          ctx.logger.warn(
            `site.json settings.${key} is not declared by theme "${themeId}" and is ignored.`,
          );
        }
      }
      return merged;
    };

    let currentSettings = await resolveSettings(ctx.config);
    const settings = currentSettings;

    // Design tokens: design system defaults, then theme tokens.css overrides.
    const tokens = {};
    if (ctx.kernel.hasContract("design")) {
      const design = ctx.resolve("design");
      if (design.tokensFile && existsSync(design.tokensFile)) {
        Object.assign(tokens, parseCssTokens(await fs.readFile(design.tokensFile, "utf8")));
      }
    }
    const themeTokensFile = path.join(themeDir, "tokens.css");
    const hasThemeTokens = existsSync(themeTokensFile);
    if (hasThemeTokens) {
      Object.assign(tokens, parseCssTokens(await fs.readFile(themeTokensFile, "utf8")));
    }
    const tokensUrl = hasThemeTokens ? "/assets/theme-tokens.css" : null;

    const templateEngine = ctx.resolve("template-engine");
    const renderer = templateEngine.createRenderer({
      root: [themeDir],
      partials: [path.join(themeDir, "partials")],
    });

    // Optional interface strings: themes/<id>/locales/<code>.json. Themes can
    // ship translations without the kernel needing to know their vocabulary.
    const themeLocales = {};
    const localesDir = path.join(themeDir, "locales");
    if (existsSync(localesDir)) {
      const localeFiles = (await fs.readdir(localesDir))
        .filter((name) => name.endsWith(".json"))
        .sort();
      for (const name of localeFiles) {
        const code = name.slice(0, -".json".length);
        const dictionary = await readJson(
          path.join(localesDir, name),
          `theme "${themeId}" locale "${code}"`,
        );
        if (
          dictionary === null ||
          typeof dictionary !== "object" ||
          Array.isArray(dictionary)
        ) {
          throw new KinexError(
            `Theme "${themeId}" locale "${code}" must contain a JSON object.`,
          );
        }
        themeLocales[code] = dictionary;
      }
    }

    const themeContract = {
      id: themeId,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description || "",
      dir: themeDir,
      builtin,
      manifest,
      tokens,
      tokensUrl,
    };
    // `settings` is a getter: reading it re-resolves defaults against the
    // current site.json, so a saved setting reaches the next build even
    // though the contract itself is registered only once.
    Object.defineProperty(themeContract, "settings", {
      enumerable: true,
      get: () => currentSettings,
    });
    // Keep the resolved values in step with the config the kernel holds.
    Object.defineProperty(themeContract, "refresh", {
      value: async () => {
        manifest.cached = manifest.cached || null;
        currentSettings = await resolveSettings(ctx.config);
        return currentSettings;
      },
    });
    ctx.provide("theme", themeContract);

    ctx.hooks.on("render:page", async (payload) => {
      const locale = payload.data.locale || {
        code: payload.data.site?.language || "en",
        lang: payload.data.site?.language || "en",
        prefix: "",
      };
      const t =
        themeLocales[locale.code] ||
        themeLocales[locale.lang] ||
        themeLocales.en ||
        themeLocales[Object.keys(themeLocales)[0]] ||
        {};
      const data = {
        ...payload.data,
        locale,
        t,
        theme: { ...payload.data.theme, tokensUrl },
      };
      const layoutHtml = await renderer.renderFile(
        `layouts/${payload.layout}`,
        data,
      );
      payload.html = await renderer.renderFile("layouts/base", {
        ...data,
        content: layoutHtml,
      });
      return payload;
    });

    ctx.hooks.on("build:afterWrite", async ({ distDir }) => {
      const assetsDir = path.join(themeDir, "assets");
      if (existsSync(assetsDir)) {
        await fs.cp(assetsDir, path.join(distDir, "assets"), {
          recursive: true,
        });
      }
      if (hasThemeTokens) {
        await fs.mkdir(path.join(distDir, "assets"), { recursive: true });
        await fs.copyFile(
          themeTokensFile,
          path.join(distDir, "assets", "theme-tokens.css"),
        );
      }
    });
  },
};
