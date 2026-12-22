import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KinexError } from "../errors.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const builtinThemesDir = path.resolve(here, "../../themes");

/**
 * Lists every theme the engine can activate: installed ones under
 * <site>/themes first, then built-ins that are not shadowed by an install.
 */
export async function listThemes(ctx) {
  const result = [];
  const seen = new Set();
  const scan = async (dir, source) => {
    if (!existsSync(dir)) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (seen.has(entry.name)) continue;
      const manifestFile = path.join(dir, entry.name, "theme.json");
      if (!existsSync(manifestFile)) continue;
      try {
        const manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
        result.push({
          id: entry.name,
          name: manifest.name || entry.name,
          version: manifest.version || "",
          engine: manifest.engine || "",
          source,
        });
        seen.add(entry.name);
      } catch {
        /* a broken manifest is reported by the theme plugin, not here */
      }
    }
  };
  await scan(ctx.paths.themes, "installed");
  await scan(builtinThemesDir, "builtin");
  return result;
}

/** Resolves an installed theme id to its directory, or null. */
export function themeDirFor(ctx, id) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(id))) return null;
  for (const dir of [ctx.paths.themes, builtinThemesDir]) {
    const candidate = path.join(dir, id);
    if (existsSync(path.join(candidate, "theme.json"))) return candidate;
  }
  return null;
}

export default {
  id: "engine-console",
  name: "Engine console",
  contract: "engine-console",
  apply(ctx) {
    const siteJson = path.join(ctx.siteDir, "site.json");

    const readConfig = async () => JSON.parse(await fs.readFile(siteJson, "utf8"));
    const writeConfig = async (config) =>
      fs.writeFile(siteJson, `${JSON.stringify(config, null, 2)}\n`);

    const themes = async () => {
      const list = await listThemes(ctx);
      const config = await readConfig();
      const active = config.theme;
      return list.map((theme) => ({ ...theme, active: theme.id === active }));
    };

    /**
     * Switches the active theme and rebuilds. The previous site.json is kept
     * in memory and restored if the build fails, so a theme that does not
     * build cannot leave the site broken.
     */
    const setTheme = async (id) => {
      if (!themeDirFor(ctx, id)) {
        throw new KinexError(`Theme "${id}" is not installed.`);
      }
      const before = await readConfig();
      if (before.theme === id) return { changed: false, id };

      const next = { ...before, theme: id };
      await writeConfig(next);
      try {
        await ctx.kernel.build();
      } catch (error) {
        await writeConfig(before);
        throw new KinexError(
          `Theme "${id}" failed to build and was rolled back: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return { changed: true, id };
    };

    const plugins = async () => {
      const config = await readConfig();
      const disabled = new Set(config.disabledPlugins || []);
      const sitePluginsDir = ctx.paths.plugins;
      const found = [];
      if (existsSync(sitePluginsDir)) {
        const entries = await fs.readdir(sitePluginsDir, { withFileTypes: true });
        entries.sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const manifestFile = path.join(sitePluginsDir, entry.name, "plugin.json");
          if (!existsSync(manifestFile)) continue;
          let manifest = {};
          try {
            manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
          } catch {
            /* leave it visible but marked broken */
          }
          found.push({
            dir: entry.name,
            id: manifest.id || entry.name,
            name: manifest.name || entry.name,
            contract: manifest.contract || "",
            enabled: !disabled.has(manifest.id || entry.name),
          });
        }
      }
      return found;
    };

    const setPlugin = async (id, enabled) => {
      const config = await readConfig();
      const current = new Set(config.disabledPlugins || []);
      const available = await plugins();
      if (!available.some((plugin) => plugin.id === id)) {
        throw new KinexError(`No site plugin with id "${id}".`);
      }
      if (enabled) current.delete(id);
      else current.add(id);

      const next = { ...config };
      if (current.size) next.disabledPlugins = [...current].sort();
      else delete next.disabledPlugins;

      await writeConfig(next);
      try {
        await ctx.kernel.build();
      } catch (error) {
        await writeConfig(config);
        throw new KinexError(
          `Plugin "${id}" could not be ${
            enabled ? "enabled" : "disabled"
          } and the change was rolled back: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return { id, enabled };
    };

    ctx.provide("engine-console", { themes, setTheme, plugins, setPlugin });
  },
};
