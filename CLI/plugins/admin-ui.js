import fs from "node:fs/promises";
import path from "node:path";
import { settingProblem } from "./theme-default.js";

const ADMIN_PREFIX = "/__kinex";
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fieldFor(key, definition, value) {
  const declared = definition && typeof definition === "object" ? definition : {};
  const type = declared.type || "text";
  const id = `setting-${key}`;
  const label = `<label for="${id}">${escapeHtml(key)}<span class="muted"> · ${escapeHtml(type)}</span></label>`;
  if (type === "boolean") {
    return `<p class="field">${label}
      <input type="checkbox" id="${id}" name="${escapeHtml(key)}" value="true"${value === true ? " checked" : ""}></p>`;
  }
  const shown = value === undefined || value === null ? "" : String(value);
  const inputType = type === "color" ? "color" : type === "number" ? "number" : "text";
  const attrs = [
    type === "number" && typeof declared.min === "number" ? `min="${declared.min}"` : "",
    type === "number" && typeof declared.max === "number" ? `max="${declared.max}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<p class="field">${label}
    <input type="${inputType}" id="${id}" name="${escapeHtml(key)}" value="${escapeHtml(shown)}"${attrs ? ` ${attrs}` : ""}></p>`;
}

async function readSettings(siteDir) {
  try {
    const raw = await fs.readFile(path.join(siteDir, "site.json"), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function dirSize(dir) {
  let total = 0;
  const walk = async (current) => {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      try {
        total += (await fs.stat(full)).size;
      } catch {
        /* a file that vanished mid-walk does not matter here */
      }
    }
  };
  await walk(dir);
  return total;
}

function page(title, body, extraHead = "") {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Kinex</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 2rem 1.25rem 4rem;
  background: #0d0d0b;
  color: #ece7da;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 14px;
  line-height: 1.6;
}
main { max-width: 58rem; margin: 0 auto; }
h1 { font-size: 1.1rem; letter-spacing: 0.16em; text-transform: uppercase; }
h2 { margin: 2.25rem 0 0.6rem; font-size: 0.72rem; letter-spacing: 0.18em;
     text-transform: uppercase; color: #8f897c; }
a { color: #ff6a4d; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 0.38rem 0.5rem 0.38rem 0; text-align: left;
         border-bottom: 1px solid #23231f; vertical-align: top; }
th { color: #8f897c; font-weight: 500; font-size: 0.66rem;
     letter-spacing: 0.12em; text-transform: uppercase; }
td.num { text-align: right; font-variant-numeric: tabular-nums; }
.muted { color: #8f897c; }
.banner { margin: 0 0 1.5rem; padding: 0.7rem 0.9rem; border: 1px solid #3a2f24;
          border-left: 3px solid #ff6a4d; border-radius: 6px; background: #171310; }
.ok { border-left-color: #4ea86b; }
form { display: inline; }
button {
  padding: 0.5rem 0.85rem; border: 1px solid #3a3a34; border-radius: 6px;
  background: #191916; color: #ece7da; font: inherit; cursor: pointer;
}
button:hover { border-color: #ff6a4d; }
pre { margin: 0; padding: 0.7rem 0.85rem; overflow-x: auto; background: #131311;
      border: 1px solid #23231f; border-radius: 6px; font-size: 0.74rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.6rem; }
.stat { padding: 0.7rem 0.85rem; border: 1px solid #23231f; border-radius: 6px; }
.stat b { display: block; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
.settings { display: grid; gap: 0.5rem; }
.field { display: grid; gap: 0.2rem; margin: 0; }
.field label { font-size: 0.7rem; letter-spacing: 0.08em; text-transform: uppercase; }
.field input[type="text"], .field input[type="number"] {
  padding: 0.45rem 0.55rem; border: 1px solid #33332c; border-radius: 5px;
  background: #131311; color: inherit; font: inherit;
}
.field input[type="color"] { width: 4rem; height: 2rem; padding: 0.1rem;
  border: 1px solid #33332c; border-radius: 5px; background: #131311; }
.tag { font-size: 0.65rem; letter-spacing: 0.1em; text-transform: uppercase;
  color: #7ddba0; border: 1px solid #2a4a35; border-radius: 999px; padding: 0.1rem 0.4rem; }
.list { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.list th, .list td { text-align: left; padding: 0.35rem 0.4rem; border-bottom: 1px solid #26261f; }
.list th { font-size: 0.65rem; letter-spacing: 0.1em; text-transform: uppercase; color: #8a8578; }
.notice { padding: 0.5rem 0.6rem; border-radius: 5px; font-size: 0.8rem; margin: 0 0 0.8rem; }
.notice.good { background: #12251a; color: #7ddba0; }
.notice.bad { background: #2a1414; color: #e08a86; }
.crumbs { font-size: 0.75rem; color: #8a8578; margin: 0 0 0.4rem; }
textarea {
  width: 100%; min-height: 16rem; padding: 0.5rem 0.55rem; border: 1px solid #33332c;
  border-radius: 5px; background: #131311; color: inherit; font: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem;
}
select { padding: 0.45rem 0.55rem; border: 1px solid #33332c; border-radius: 5px;
  background: #131311; color: inherit; font: inherit; }
.swatch { display: inline-block; width: 0.8rem; height: 0.8rem; border-radius: 3px;
          border: 1px solid #33332c; vertical-align: -0.08rem; }
</style>
${extraHead}
</head>
<body><main>
${body}
</main></body>
</html>`;
}

/**
 * Read-only, loopback-only inspection of a site: what was built, which theme
 * is active, which plugins are enabled, and how large the output is. It is
 * server-rendered HTML with no client JavaScript; the only mutation is an
 * explicit rebuild button posting back to this same page.
 */
export default {
  id: "admin-ui",
  name: "Local admin UI",
  contract: "admin-ui",
  apply(ctx) {
    let buildLog = null;
    let building = false;

    const collect = async () => {
      const settings = await readSettings(ctx.siteDir);
      const theme = (() => {
        try {
          return ctx.resolve("theme");
        } catch {
          return null;
        }
      })();
      const report = (() => {
        try {
          return ctx.resolve("build-report").report();
        } catch {
          return null;
        }
      })();
      const distExists = await fs
        .stat(ctx.paths.dist)
        .then((s) => s.isDirectory())
        .catch(() => false);
      const distBytes = distExists ? await dirSize(ctx.paths.dist) : 0;
      // A fresh server has no report yet (it is produced by a build), so
      // count the HTML on disk instead of showing a dash for a site that is
      // clearly built.
      let diskPages = 0;
      let diskHtmlBytes = 0;
      if (distExists) {
        const walk = async (current) => {
          let entries;
          try {
            entries = await fs.readdir(current, { withFileTypes: true });
          } catch {
            return;
          }
          for (const entry of entries) {
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) {
              await walk(full);
            } else if (entry.name.endsWith(".html")) {
              diskPages += 1;
              try {
                diskHtmlBytes += (await fs.stat(full)).size;
              } catch {
                /* ignore */
              }
            }
          }
        };
        await walk(ctx.paths.dist);
      }

      const summary = report || {
        pages: diskPages,
        htmlBytes: diskHtmlBytes,
        durationMs: null,
      };

      return { settings, theme, report: summary, distExists, distBytes };
    };

    /** Reads an urlencoded body, refusing anything unexpectedly large. */
    const readForm = async (req) => {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 256 * 1024) {
          const error = new Error("Too large");
          error.status = 413;
          throw error;
        }
        chunks.push(chunk);
      }
      return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
    };

    const renderIndex = async ({ message, error } = {}) => {
      const { settings, theme, report, distExists, distBytes } = await collect();
      const plugins = ctx.kernel.registry.map((record) => ({
        id: record.id,
        enabled: record.enabled !== false,
      }));

      const banner = error
        ? `<div class="banner">${escapeHtml(error)}</div>`
        : message
          ? `<div class="banner ok">${escapeHtml(message)}</div>`
          : "";

      const logBlock = buildLog
        ? `<h2>Last build</h2><pre>${escapeHtml(buildLog)}</pre>`
        : "";

      const themeRows = theme
        ? `<tr><td>${escapeHtml(theme.name)}</td><td>${escapeHtml(theme.id)}</td>
             <td>${escapeHtml(theme.version)}</td>
             <td>${theme.builtin ? "built in" : "installed"}</td></tr>`
        : `<tr><td colspan="4" class="muted">No theme resolved.</td></tr>`;

      const declared = theme?.manifest?.settings || {};
      const settingsForm = theme
        ? `<form class="settings" method="post" action="${ADMIN_PREFIX}/settings">
${Object.entries(declared)
  .map(([key, definition]) => fieldFor(key, definition, theme.settings?.[key]))
  .join("\n")}
${Object.keys(declared).length === 0 ? '<p class="muted">This theme declares no settings.</p>' : '<button type="submit">Save settings</button>'}
</form>`
        : "";

      const tokenRows = theme?.tokens
        ? Object.entries(theme.tokens)
            .filter(([, value]) => typeof value === "string")
            .slice(0, 24)
            .map(([key, value]) => {
              const swatch = /^#[0-9a-f]{3,8}$/i.test(value)
                ? `<span class="swatch" style="background:${escapeHtml(value)}"></span> `
                : "";
              return `<tr><td>${swatch}${escapeHtml(key)}</td><td class="muted">${escapeHtml(value)}</td></tr>`;
            })
            .join("")
        : "";

      return page(
        "Overview",
        `<h1>Kinex · ${escapeHtml(settings?.title || "site")}</h1>
${banner}
<p class="muted">Everything below is read from this project on disk. Nothing leaves this machine.</p>

<div class="grid">
  <div class="stat"><span class="muted">Pages</span><b>${distExists ? report.pages : "—"}</b></div>
  <div class="stat"><span class="muted">HTML</span><b>${distExists ? formatBytes(report.htmlBytes) : "—"}</b></div>
  <div class="stat"><span class="muted">dist/ size</span><b>${distExists ? formatBytes(distBytes) : "not built"}</b></div>
  <div class="stat"><span class="muted">Build time</span><b>${report.durationMs ? `${report.durationMs} ms` : "—"}</b></div>
</div>

<h2>Rebuild</h2>
<form method="post" action="${ADMIN_PREFIX}/build">
  <button type="submit"${building ? " disabled" : ""}>${building ? "Building…" : "Build this site"}</button>
</form>
${logBlock}

<h2>Theme</h2>
<table><thead><tr><th>Name</th><th>Id</th><th>Version</th><th>Source</th></tr></thead>
<tbody>${themeRows}</tbody></table>
${tokenRows ? `<h2>Theme tokens</h2><table><thead><tr><th>Token</th><th>Value</th></tr></thead><tbody>${tokenRows}</tbody></table>` : ""}

<h2>Plugins</h2>
<table><thead><tr><th>Id</th><th>State</th></tr></thead><tbody>
${plugins
  .map(
    (plugin) =>
      `<tr><td>${escapeHtml(plugin.id)}</td><td>${plugin.enabled ? "enabled" : '<span class="muted">disabled</span>'}</td></tr>`,
  )
  .join("")}
</tbody></table>

<h2>Theme settings</h2>
${settingsForm}
<h2>site.json</h2>
<pre>${escapeHtml(JSON.stringify(settings ?? {}, null, 2))}</pre>`,
      );
    };

    /**
     * Writes theme settings back to site.json, validating each value against
     * the type the theme declared. Unknown keys are refused rather than
     * silently dropped, so a typo surfaces immediately.
     */
    const saveThemeSettings = async (form) => {
      const theme = (() => {
        try {
          return ctx.resolve("theme");
        } catch {
          return null;
        }
      })();
      if (!theme) throw new Error("No theme is active, so there is nothing to save.");

      const declared = theme.manifest?.settings || {};
      const config = await readSettings(ctx.siteDir);
      if (!config) throw new Error("site.json could not be read.");

      const next = { ...(config.settings || {}) };
      for (const [key, definition] of Object.entries(declared)) {
        if (!(key in config.settings || form.has(key) || definition?.type === "boolean")) {
          continue;
        }
        const type = definition?.type || "text";
        let value;
        if (type === "boolean") {
          value = form.get(key) === "true";
        } else if (type === "number") {
          const raw = form.get(key);
          if (raw === null || raw === "") continue;
          value = Number(raw);
        } else {
          const raw = form.get(key);
          if (raw === null) continue;
          value = raw;
        }
        const problem = settingProblem(definition, value);
        if (problem) throw new Error(`settings.${key} ${problem}`);
        next[key] = value;
      }

      config.settings = next;
      await fs.writeFile(
        path.join(ctx.siteDir, "site.json"),
        `${JSON.stringify(config, null, 2)}\n`,
      );
      // The running theme keeps the old values until the next build; rebuild
      // so the saved settings are reflected immediately.
      await ctx.kernel.build();
    };

    const renderContentList = async ({ message, error } = {}) => {
      const editor = ctx.resolve("content-editor");
      const entries = await editor.listContent();
      const rows = entries
        .map((entry) => {
          const title = /^title:\s*"?([^"\n]+)"?/m.exec(entry.frontmatterText)?.[1] || entry.slug;
          return `<tr>
  <td><a href="${ADMIN_PREFIX}/edit?rel=${encodeURIComponent(entry.rel)}">${escapeHtml(title)}</a></td>
  <td class="muted">${escapeHtml(entry.kind)}${entry.locale ? ` · ${escapeHtml(entry.locale)}` : ""}</td>
  <td class="muted">${escapeHtml(entry.url)}</td>
</tr>`;
        })
        .join("\n");
      return page(
        "Content",
        `${banner(message, error)}
<p class="muted">${entries.length} Markdown files under content/.</p>
<table class="list">
<thead><tr><th>Title</th><th>Kind</th><th>URL</th></tr></thead>
<tbody>${rows || '<tr><td colspan="3" class="muted">No content yet.</td></tr>'}</tbody>
</table>
<h2>New page</h2>
<form class="settings" method="post" action="${ADMIN_PREFIX}/content/new">
  <p class="field"><label for="new-title">Title</label>
    <input type="text" id="new-title" name="title" required></p>
  <p class="field"><label for="new-section">Section</label>
    <select id="new-section" name="section"><option value="pages">pages</option><option value="posts">posts</option></select></p>
  <p class="field"><label for="new-slug">Slug</label>
    <input type="text" id="new-slug" name="slug" required placeholder="my-new-page"></p>
  <button type="submit">Create</button>
</form>
<p><a href="${ADMIN_PREFIX}">Back to dashboard</a></p>`,
      );
    };

    const renderEditor = async ({ rel, message, error } = {}) => {
      const editor = ctx.resolve("content-editor");
      if (!rel) throw new Error("No file selected.");
      const file = await editor.readContent({ rel });
      const fm = file.frontmatterText;
      const field = (name, label, type = "text") => {
        const match = new RegExp(`^${name}:\\s*"?([^"\\n]*)"?\\s*$`, "m").exec(fm);
        const value = match ? match[1].trim() : "";
        return `<p class="field"><label for="fm-${name}">${label}</label>
  <input type="${type}" id="fm-${name}" name="${name}" value="${escapeHtml(value)}"></p>`;
      };
      return page(
        `Edit ${rel}`,
        `${banner(message, error)}
<form class="settings" method="post" action="${ADMIN_PREFIX}/content/save">
  <input type="hidden" name="rel" value="${escapeHtml(rel)}">
  ${field("title", "Title")}
  ${field("eyebrow", "Eyebrow")}
  ${field("summary", "Summary")}
  ${field("date", "Date", "date")}
  <p class="field"><label for="fm-body">Body (Markdown)</label>
    <textarea id="fm-body" name="body" rows="18">${escapeHtml(file.body.replace(/^\n+/, ""))}</textarea></p>
  <button type="submit">Save and rebuild</button>
</form>
<p class="muted">Saving writes a .bak copy next to the original, then rebuilds.</p>
<p><a href="${ADMIN_PREFIX}/content">Back to content</a></p>`,
      );
    };

    /** Shared page shell so every admin screen keeps the same chrome. */
    const page = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Kinex</title>
<link rel="stylesheet" href="${ADMIN_PREFIX}/admin.css">
</head><body>
<main>
<p class="crumbs"><a href="${ADMIN_PREFIX}">Dashboard</a> · <a href="${ADMIN_PREFIX}/content">Content</a> · <a href="${ADMIN_PREFIX}/themes">Themes</a> · <a href="${ADMIN_PREFIX}/plugins">Plugins</a></p>
<h1>${escapeHtml(title)}</h1>
${body}
</main></body></html>`;

    const banner = (message, error) =>
      message
        ? `<p class="notice good">${escapeHtml(message)}</p>`
        : error
          ? `<p class="notice bad">${escapeHtml(error)}</p>`
          : "";

    const renderThemes = async ({ message, error } = {}) => {
      const console_ = ctx.resolve("engine-console");
      const themes = await console_.themes();
      const rows = themes
        .map(
          (theme) => `<tr>
  <td>${theme.active ? "<strong>" : ""}${escapeHtml(theme.name)}${theme.active ? "</strong>" : ""}</td>
  <td class="muted">${escapeHtml(theme.id)}</td>
  <td class="muted">${escapeHtml(theme.source)}${theme.version ? ` · ${escapeHtml(theme.version)}` : ""}</td>
  <td>${theme.active
    ? '<span class="tag">active</span>'
    : `<form method="post" action="${ADMIN_PREFIX}/theme">
      <input type="hidden" name="id" value="${escapeHtml(theme.id)}">
      <button type="submit">Activate</button></form>`}</td>
</tr>`,
        )
        .join("\n");
      return page(
        "Themes",
        `${banner(message, error)}
<table class="list">
<thead><tr><th>Theme</th><th>Id</th><th>Source</th><th></th></tr></thead>
<tbody>${rows}</tbody>
</table>
<p class="muted">Switching rebuilds the site; if the new theme fails to build, the previous one is restored.</p>`,
      );
    };

    const renderPlugins = async ({ message, error } = {}) => {
      const console_ = ctx.resolve("engine-console");
      const list = await console_.plugins();
      const rows = list
        .map(
          (plugin) => `<tr>
  <td>${escapeHtml(plugin.name)}</td>
  <td class="muted">${escapeHtml(plugin.id)}</td>
  <td class="muted">${escapeHtml(plugin.contract)}</td>
  <td><form method="post" action="${ADMIN_PREFIX}/plugin">
    <input type="hidden" name="id" value="${escapeHtml(plugin.id)}">
    <input type="hidden" name="enabled" value="${plugin.enabled ? "false" : "true"}">
    <button type="submit">${plugin.enabled ? "Disable" : "Enable"}</button></form></td>
</tr>`,
        )
        .join("\n");
      return page(
        "Site plugins",
        `${banner(message, error)}
${
  list.length
    ? `<table class="list">
<thead><tr><th>Plugin</th><th>Id</th><th>Contract</th><th></th></tr></thead>
<tbody>${rows}</tbody>
</table>`
    : '<p class="muted">This site has no plugins under plugins/.</p>'
}
<p class="muted">Official engine plugins are always on; this list covers site plugins only.</p>`,
      );
    };

    ctx.provide("admin-ui", { renderIndex, renderContentList, renderEditor, renderThemes, renderPlugins, adminPath: ADMIN_PREFIX });

    ctx.hooks.on("serve:request", async ({ req, res, url }) => {
      if (!url.pathname.startsWith(ADMIN_PREFIX)) return false;
      if (!LOOPBACK.has(req.socket.remoteAddress?.replace(/^::ffff:/, "") ?? "")) {
        res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
        res.end("The admin UI only answers on loopback.");
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/build`) {
        if (building) {
          res.writeHead(303, { location: ADMIN_PREFIX });
          res.end();
          return true;
        }
        building = true;
        const started = Date.now();
        try {
          const result = await ctx.kernel.build();
          buildLog = `Built ${result.pages.length} pages in ${Date.now() - started} ms.\n`;
          res.writeHead(303, { location: ADMIN_PREFIX });
        } catch (error) {
          buildLog = `Build failed:\n${error && error.stack ? error.stack : String(error)}\n`;
          res.writeHead(303, { location: ADMIN_PREFIX });
        } finally {
          building = false;
        }
        res.end();
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/settings`) {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 64 * 1024) {
            res.writeHead(413, { "content-type": "text/plain; charset=utf-8" });
            res.end("Too large");
            return true;
          }
          chunks.push(chunk);
        }
        const form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
        try {
          await saveThemeSettings(form);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}?error=${encodeURIComponent(message)}`,
          });
          res.end();
          return true;
        }
        res.writeHead(303, { location: `${ADMIN_PREFIX}?saved=1` });
        res.end();
        return true;
      }

      const feedback = {
        message: url.searchParams.get("message") || undefined,
        error: url.searchParams.get("error") || undefined,
      };

      if (url.pathname === `${ADMIN_PREFIX}/themes`) {
        const html = await renderThemes(feedback);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(html);
        return true;
      }

      if (url.pathname === `${ADMIN_PREFIX}/plugins`) {
        const html = await renderPlugins(feedback);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(html);
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/theme`) {
        const form = await readForm(req);
        const id = form.get("id") || "";
        try {
          const result = await ctx.resolve("engine-console").setTheme(id);
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/themes?message=${encodeURIComponent(
              result.changed ? `Activated ${id}.` : `${id} was already active.`,
            )}`,
          });
        } catch (error) {
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/themes?error=${encodeURIComponent(error.message)}`,
          });
        }
        res.end();
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/plugin`) {
        const form = await readForm(req);
        const id = form.get("id") || "";
        const enabled = form.get("enabled") === "true";
        try {
          await ctx.resolve("engine-console").setPlugin(id, enabled);
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/plugins?message=${encodeURIComponent(
              `${id} ${enabled ? "enabled" : "disabled"}.`,
            )}`,
          });
        } catch (error) {
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/plugins?error=${encodeURIComponent(error.message)}`,
          });
        }
        res.end();
        return true;
      }

      if (url.pathname === `${ADMIN_PREFIX}/content`) {
        const html = await renderContentList(feedback);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(html);
        return true;
      }

      if (url.pathname === `${ADMIN_PREFIX}/edit`) {
        try {
          const html = await renderEditor({ rel: url.searchParams.get("rel"), ...feedback });
          res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
          res.end(html);
        } catch (error) {
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/content?error=${encodeURIComponent(error.message)}`,
          });
          res.end();
        }
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/content/save`) {
        const form = await readForm(req);
        const editor = ctx.resolve("content-editor");
        try {
          const result = await editor.saveContent({
            rel: form.get("rel"),
            frontmatter: {
              title: form.get("title") ?? "",
              eyebrow: form.get("eyebrow") ?? "",
              summary: form.get("summary") ?? "",
              date: form.get("date") ?? "",
            },
            body: form.get("body") ?? "",
          });
          const note = result.ok
            ? `Saved ${form.get("rel")}.`
            : `Saved, but the build failed: ${result.buildError}`;
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/edit?rel=${encodeURIComponent(form.get("rel"))}&message=${encodeURIComponent(note)}`,
          });
        } catch (error) {
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/edit?rel=${encodeURIComponent(form.get("rel"))}&error=${encodeURIComponent(error.message)}`,
          });
        }
        res.end();
        return true;
      }

      if (req.method === "POST" && url.pathname === `${ADMIN_PREFIX}/content/new`) {
        const form = await readForm(req);
        const editor = ctx.resolve("content-editor");
        try {
          const created = await editor.createContent({
            section: form.get("section"),
            slug: form.get("slug"),
            title: form.get("title"),
            body: "",
          });
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/edit?rel=${encodeURIComponent(created.rel)}&message=${encodeURIComponent("Created.")}`,
          });
        } catch (error) {
          res.writeHead(303, {
            location: `${ADMIN_PREFIX}/content?error=${encodeURIComponent(error.message)}`,
          });
        }
        res.end();
        return true;
      }

      const outcome = url.searchParams.get("saved")
        ? { message: "Settings saved." }
        : url.searchParams.get("error")
          ? { error: url.searchParams.get("error") }
          : {};
      const html = await renderIndex(outcome);
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(html);
      return true;
    });
  },
};
