import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const runtimeDir = path.resolve(here, "../../Theme/Website/src/runtime");

const STYLESHEET_TAG = '<link rel="stylesheet" href="/assets/build-report.css">';
const STYLESHEET_LINK_BYTES = Buffer.byteLength(`  ${STYLESHEET_TAG}\n`, "utf8");
const PANEL_MARKER = "data-kx-report";

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Counts what the build actually wrote. Every number here comes from the
 * files on disk after the build, not from an estimate.
 */
/**
 * Measures the built site from the files on disk.
 *
 * Every figure in the panel comes from `stat` on `dist/`, so the panel can
 * never claim a size the build did not produce. It runs again after each
 * injection because the panel itself changes the numbers it reports.
 */
async function measure(distDir, pageCount, durationMs) {
  let totalBytes = 0;
  let htmlBytes = 0;
  const byKind = new Map();

  const walk = async (dir) => {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      let stat;
      try {
        stat = await fs.stat(full);
      } catch {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase() || "(none)";
      byKind.set(ext, (byKind.get(ext) || 0) + stat.size);
      totalBytes += stat.size;
      if (ext === ".html" || ext === ".htm") htmlBytes += stat.size;
    }
  };
  await walk(distDir);

  const assets = [...byKind.entries()]
    .map(([ext, bytes]) => ({ ext, bytes }))
    .sort((a, b) => b.bytes - a.bytes);

  return { pages: pageCount, htmlBytes, totalBytes, assets, durationMs };
}

export function renderReportPanel(report, options = {}) {
  const { label = "Build report", mount = "footer" } = options;
  const rows = report.assets
    .slice(0, 6)
    .map(
      (asset) =>
        `<li><span class="report-ext">${escapeHtml(asset.ext)}</span><span class="report-bytes">${formatBytes(asset.bytes)}</span></li>`,
    )
    .join("");

  // The summary is real text: with scripting off it is still a readable
  // statement of what the build produced.
  return `<details class="build-report" ${PANEL_MARKER} data-kx-report-mount="${escapeHtml(mount)}">
  <summary>
    <span class="report-label">${escapeHtml(label)}</span>
    <span class="report-headline">${report.pages} pages · ${formatBytes(report.htmlBytes)} HTML · ${formatBytes(report.totalBytes)} total</span>
  </summary>
  <dl class="report-grid">
    <div><dt>Pages</dt><dd>${report.pages}</dd></div>
    <div><dt>HTML</dt><dd>${formatBytes(report.htmlBytes)}</dd></div>
    <div><dt>Everything on disk</dt><dd>${formatBytes(report.totalBytes)}</dd></div>
    <div><dt>Build time</dt><dd>${report.durationMs} ms</dd></div>
  </dl>
  ${rows ? `<ul class="report-assets">${rows}</ul>` : ""}
  <p class="report-note">Measured after the build from the files written to <code>dist/</code>.</p>
</details>`;
}

export function injectReport(html, panelHtml) {
  if (typeof html !== "string" || !panelHtml) return html;
  let out = html;
  if (!out.includes(STYLESHEET_TAG)) {
    if (/<\/head\s*>/i.test(out)) {
      out = out.replace(/<\/head\s*>/i, (match) => `  ${STYLESHEET_TAG}\n${match}`);
    } else {
      out = `${STYLESHEET_TAG}\n${out}`;
    }
  }
  if (out.includes(PANEL_MARKER)) return out;
  if (/<\/main\s*>/i.test(out)) {
    out = out.replace(/<\/main\s*>/i, (match) => `${panelHtml}\n${match}`);
  } else if (/<\/body\s*>/i.test(out)) {
    out = out.replace(/<\/body\s*>/i, (match) => `${panelHtml}\n${match}`);
  } else {
    out = `${out}\n${panelHtml}`;
  }
  return out;
}

export default {
  id: "build-report",
  name: "Build report panel",
  contract: "build-report",
  apply(ctx) {
    let lastReport = null;
    ctx.provide("build-report", {
      formatBytes,
      renderReportPanel,
      report: () => lastReport,
    });

    ctx.hooks.on("build:done", async ({ distDir, pages, durationMs }) => {
      const options = ctx.options || {};
      if (options.enabled === false) return;
      const list = Array.isArray(pages) ? pages : [];
      const label = options.label || "Build report";
      const duration = Number.isFinite(durationMs) ? durationMs : 0;

      const assetsDir = path.join(distDir, "assets");
      await fs.mkdir(assetsDir, { recursive: true });
      await fs.copyFile(
        path.join(runtimeDir, "build-report.css"),
        path.join(assetsDir, "build-report.css"),
      );

      // The panel changes the bytes it reports, so write it, re-measure the
      // disk, and repeat until the printed numbers match the files. Three
      // passes are enough in practice; the loop stops early when stable.
      let panel = "";
      let report = null;
      for (let pass = 0; pass < 4; pass += 1) {
        report = await measure(distDir, list.length, duration);
        const next = renderReportPanel(report, { label });
        if (next === panel) break;
        panel = next;
        for (const page of list) {
          const target = path.join(distDir, page.outPath);
          const html = injectReport(page.html, panel);
          if (html !== page.html) await fs.writeFile(target, html);
        }
      }
      lastReport = report;
    });
  },
};
