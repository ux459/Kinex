import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const runtimeDir = path.resolve(here, "../../Theme/Website/src/runtime");

const STYLESHEET_TAG = '<link rel="stylesheet" href="/assets/motion-director.css">';
const SCRIPT_TAG = '<script src="/assets/motion-director.js" defer></script>';

// Every page loads the director because the section menu, capability tiers,
// and shared-element transitions are site chrome rather than page content.
export const PAGE_USES_DIRECTOR = /<[a-z][^>]*\sdata-md-(?:menu|particles|parallax)/i;

export function injectDirectorAssets(html) {
  if (typeof html !== "string") return html;
  let out = html;
  if (!out.includes(STYLESHEET_TAG)) {
    if (/<\/head\s*>/i.test(out)) {
      out = out.replace(
        /<\/head\s*>/i,
        (match) => `  ${STYLESHEET_TAG}\n${match}`,
      );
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
  id: "motion-director",
  name: "Motion director",
  contract: "motion-director",
  apply(ctx) {
    ctx.provide("motion-director", {
      scriptUrl: "/assets/motion-director.js",
      stylesheetUrl: "/assets/motion-director.css",
      tiers: ["minimal", "low", "standard", "high"],
      transitions: ["view-transition", "shared-element", "veil"],
      effects: ["menu", "reveal", "parallax", "particles", "magnetic", "counters"],
    });

    ctx.hooks.on("build:beforeWrite", (payload) => {
      const pages = Array.isArray(payload.pages) ? payload.pages : [];
      return {
        ...payload,
        pages: pages.map((page) => ({
          ...page,
          html: injectDirectorAssets(page.html),
        })),
      };
    });

    ctx.hooks.on("build:afterWrite", async ({ distDir }) => {
      const assetsDir = path.join(distDir, "assets");
      await fs.mkdir(assetsDir, { recursive: true });
      await fs.copyFile(
        path.join(runtimeDir, "motion-director.js"),
        path.join(assetsDir, "motion-director.js"),
      );
      await fs.copyFile(
        path.join(runtimeDir, "motion-director.css"),
        path.join(assetsDir, "motion-director.css"),
      );
    });
  },
};
