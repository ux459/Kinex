import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// The browser runtimes live with the official theme sources. Keeping one
// copy avoids split-brain between the plugin pipeline and Theme/Website.
const runtimeDir = path.resolve(here, "../../Theme/Website/src/runtime");

// A page uses motion only when a real tag carries a `data-kx` attribute;
// escaped code examples such as `&lt;figure data-kx="cause"&gt;` do not count.
export const PAGE_USES_MOTION = /<[a-z][^>]*\sdata-kx(?=[\s=>/])/i;
const STYLESHEET_TAG = '<link rel="stylesheet" href="/assets/explain-motion.css">';
const SCRIPT_TAG = '<script src="/assets/kinex.js" defer></script>';

export function usesMotion(html) {
  return typeof html === "string" && PAGE_USES_MOTION.test(html);
}

/**
 * Add the runtime stylesheet and script only to pages that actually contain
 * explanatory-motion markup (`data-kx`). Pages without it stay untouched.
 */
export function injectMotionAssets(html) {
  if (!usesMotion(html)) return html;
  let out = html;
  // Check for the actual tags, not the asset paths: a page may document
  // `/assets/kinex.js` in prose or a code sample and still need the runtime.
  if (!out.includes(STYLESHEET_TAG)) {
    if (/<\/head\s*>/i.test(out)) {
      out = out.replace(/<\/head\s*>/i, (match) => `  ${STYLESHEET_TAG}\n${match}`);
    } else {
      out = `${STYLESHEET_TAG}\n${out}`;
    }
  }
  if (!out.includes(SCRIPT_TAG)) {
    if (/<\/body\s*>/i.test(out)) {
      out = out.replace(/<\/body\s*>/i, (match) => `  ${SCRIPT_TAG}\n${match}`);
    } else {
      out = `${out}\n${SCRIPT_TAG}`;
    }
  }
  return out;
}

export default {
  id: "explain-motion",
  name: "Explanatory motion runtime",
  contract: "explain-motion",
  apply(ctx) {
    ctx.provide("explain-motion", {
      scriptUrl: "/assets/kinex.js",
      stylesheetUrl: "/assets/explain-motion.css",
      primitives: ["cause", "flow", "aggregate"],
      defaultDuration: 1100,
      minDuration: 100,
      maxDuration: 10000,
    });

    ctx.hooks.on("build:beforeWrite", (payload) => {
      const pages = Array.isArray(payload.pages) ? payload.pages : [];
      return {
        ...payload,
        pages: pages.map((page) =>
          usesMotion(page.html) ? { ...page, html: injectMotionAssets(page.html) } : page,
        ),
      };
    });

    ctx.hooks.on("build:afterWrite", async ({ distDir, pages }) => {
      const list = Array.isArray(pages) ? pages : [];
      if (!list.some((page) => usesMotion(page.html))) return;
      const assetsDir = path.join(distDir, "assets");
      await fs.mkdir(assetsDir, { recursive: true });
      await fs.copyFile(
        path.join(runtimeDir, "kinex.js"),
        path.join(assetsDir, "kinex.js"),
      );
      await fs.copyFile(
        path.join(runtimeDir, "explain-motion.css"),
        path.join(assetsDir, "explain-motion.css"),
      );
    });
  },
};
