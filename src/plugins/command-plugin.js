import fs from "node:fs/promises";
import path from "node:path";
import { KinexError } from "../errors.js";

async function updateSitePlugins(ctx, mutate) {
  const file = path.join(ctx.siteDir, "site.json");
  const raw = JSON.parse(await fs.readFile(file, "utf8"));
  if (!raw.plugins || typeof raw.plugins !== "object" || Array.isArray(raw.plugins)) {
    raw.plugins = {};
  }
  mutate(raw.plugins);
  await fs.writeFile(file, JSON.stringify(raw, null, 2) + "\n");
}

export default {
  id: "command-plugin",
  name: "plugin commands",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "plugin",
      description: "Inspect and toggle plugins for this site",
      configure(cmd) {
        cmd
          .command("list")
          .description("List official and site plugins with their state")
          .action(() => {
            for (const record of ctx.kernel.registry) {
              const state = record.enabled ? "on " : "off";
              ctx.logger.info(
                `${state}  ${record.id}  [${record.contract || "hook"}]  (${record.source})`,
              );
            }
          });

        cmd
          .command("disable <id>")
          .description("Disable a plugin in site.json")
          .action(async (id) => {
            if (!ctx.kernel.registry.some((record) => record.id === id)) {
              throw new KinexError(`Unknown plugin "${id}". Run \`kinex plugin list\`.`);
            }
            await updateSitePlugins(ctx, (plugins) => {
              plugins[id] = false;
            });
            ctx.logger.info(`Plugin "${id}" disabled in site.json.`);
          });

        cmd
          .command("enable <id>")
          .description("Enable a plugin in site.json (back to its default options)")
          .action(async (id) => {
            if (!ctx.kernel.registry.some((record) => record.id === id)) {
              throw new KinexError(`Unknown plugin "${id}". Run \`kinex plugin list\`.`);
            }
            await updateSitePlugins(ctx, (plugins) => {
              delete plugins[id];
            });
            ctx.logger.info(`Plugin "${id}" enabled in site.json.`);
          });
      },
    });
  },
};
