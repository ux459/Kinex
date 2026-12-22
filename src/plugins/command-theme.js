import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KinexError } from "../errors.js";
import { validateThemeManifest } from "./theme-default.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const builtinThemesDir = path.resolve(here, "../../themes");
const REQUIRED_LAYOUTS = ["base", "index", "archive", "post", "page", "404"];

async function readManifest(themeDir) {
  const manifest = JSON.parse(
    await fs.readFile(path.join(themeDir, "theme.json"), "utf8"),
  );
  validateThemeManifest(manifest, `Theme manifest in ${themeDir}`);
  return manifest;
}

async function installedThemes(ctx) {
  const result = [];
  const themesDir = ctx.paths.themes;
  const installedIds = new Set();
  if (existsSync(themesDir)) {
    const entries = await fs.readdir(themesDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(themesDir, entry.name);
      if (!existsSync(path.join(dir, "theme.json"))) continue;
      try {
        const manifest = await readManifest(dir);
        result.push({ ...manifest, dir, source: "installed" });
        installedIds.add(entry.name);
      } catch (error) {
        ctx.logger.warn(`Skipping theme "${entry.name}": ${error.message}`);
      }
    }
  }
  if (existsSync(builtinThemesDir)) {
    const entries = await fs.readdir(builtinThemesDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (installedIds.has(entry.name)) continue;
      const dir = path.join(builtinThemesDir, entry.name);
      if (!existsSync(path.join(dir, "theme.json"))) continue;
      try {
        const manifest = await readManifest(dir);
        result.push({ ...manifest, dir, source: "builtin" });
      } catch (error) {
        ctx.logger.warn(`Skipping built-in theme "${entry.name}": ${error.message}`);
      }
    }
  }
  return result;
}

async function updateSiteJson(ctx, mutate) {
  const file = path.join(ctx.siteDir, "site.json");
  const raw = JSON.parse(await fs.readFile(file, "utf8"));
  mutate(raw);
  await fs.writeFile(file, JSON.stringify(raw, null, 2) + "\n");
}

export default {
  id: "command-theme",
  name: "theme commands",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "theme",
      description: "Inspect, install, and switch themes",
      configure(cmd) {
        cmd
          .command("list")
          .description("List installed and built-in themes")
          .action(async () => {
            const themes = await installedThemes(ctx);
            if (themes.length === 0) {
              ctx.logger.info("No themes found.");
              return;
            }
            const current = ctx.config.theme;
            for (const theme of themes) {
              const marker = theme.id === current ? "*" : " ";
              const source =
                theme.source === "builtin" ? " (built-in)" : "";
              ctx.logger.info(
                `${marker} ${theme.id}  ${theme.version}  ${theme.name}${source}`,
              );
            }
          });

        cmd
          .command("add <path>")
          .description("Install a theme package from a directory into themes/")
          .action(async (sourcePath) => {
            const source = path.resolve(process.cwd(), sourcePath);
            if (!existsSync(path.join(source, "theme.json"))) {
              throw new KinexError(
                `No theme.json found in ${source}. Point to a theme package directory.`,
              );
            }
            const manifest = await readManifest(source);
            for (const layout of REQUIRED_LAYOUTS) {
              if (!existsSync(path.join(source, "layouts", `${layout}.html`))) {
                throw new KinexError(
                  `Theme "${manifest.id}" is missing required layout layouts/${layout}.html.`,
                );
              }
            }
            const destination = path.join(ctx.paths.themes, manifest.id);
            if (existsSync(destination)) {
              throw new KinexError(
                `Theme "${manifest.id}" is already installed at ${destination}.`,
              );
            }
            await fs.mkdir(ctx.paths.themes, { recursive: true });
            await fs.cp(source, destination, { recursive: true });
            ctx.logger.info(
              `Installed theme "${manifest.id}" (${manifest.name} ${manifest.version}) into ${destination}. Activate it with \`kinex theme use ${manifest.id}\`.`,
            );
          });

        cmd
          .command("use <id>")
          .description("Switch this site to an installed or built-in theme")
          .action(async (id) => {
            const installed = existsSync(
              path.join(ctx.paths.themes, id, "theme.json"),
            );
            const builtin =
              /^[a-z0-9][a-z0-9-]*$/.test(id) &&
              existsSync(path.join(builtinThemesDir, id, "theme.json"));
            if (!installed && !builtin) {
              throw new KinexError(
                `Theme "${id}" is not installed or built in. Run \`kinex theme list\` to see available themes.`,
              );
            }
            await updateSiteJson(ctx, (raw) => {
              raw.theme = id;
            });
            ctx.config.theme = id;
            ctx.logger.info(
              `Active theme set to "${id}". Run \`kinex build\` or restart \`kinex dev\`.`,
            );
          });
      },
    });
  },
};
