import chokidar from "chokidar";
import path from "node:path";
import { existsSync } from "node:fs";
import { KinexError } from "../errors.js";

export default {
  id: "command-dev",
  name: "dev command",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "dev",
      description: "Build, serve locally, and rebuild when source files change",
      configure(cmd) {
        cmd.option("-p, --port <port>", "Port to listen on");
        cmd.action(async (options) => {
          const server = ctx.resolve("server");
          const configuredPort = ctx.kernel.pluginOptions("dev-server").port;
          const port = Number(options.port ?? configuredPort ?? 3100);
          if (!Number.isInteger(port) || port < 0 || port > 65535) {
            throw new KinexError(`Invalid port "${options.port}".`);
          }

          await ctx.kernel.build();
          const handle = await server.start({ dir: ctx.paths.dist, port });
          ctx.logger.info(`Kinex dev server running at ${handle.url}`);

          const watchPaths = ["site.json", "content", "themes", "plugins", "public"]
            .map((name) => path.join(ctx.siteDir, name))
            .filter((target) => existsSync(target));
          const watcher = chokidar.watch(watchPaths, {
            ignoreInitial: true,
            ignored: (filePath) => {
              const relative = path.relative(ctx.siteDir, filePath);
              return (
                relative === "dist" ||
                relative.startsWith("dist" + path.sep) ||
                relative.split(path.sep).some((part) => part.startsWith("."))
              );
            },
          });

          let building = false;
          let pending = null;
          let timer = null;

          async function rebuild(changedPath) {
            if (building) {
              pending = changedPath;
              return;
            }
            building = true;
            try {
              await ctx.kernel.build();
              ctx.logger.info(
                `Rebuilt after change to ${changedPath ? path.relative(ctx.siteDir, changedPath) : "source"}`,
              );
            } catch (error) {
              ctx.logger.error(`Build failed: ${error.message}`);
            } finally {
              building = false;
              if (pending) {
                const next = pending;
                pending = null;
                await rebuild(next);
              }
            }
          }

          watcher.on("all", (_event, changedPath) => {
            clearTimeout(timer);
            timer = setTimeout(() => {
              rebuild(changedPath);
            }, 60);
          });

          let closing = false;
          const shutdown = async () => {
            if (closing) return;
            closing = true;
            clearTimeout(timer);
            await watcher.close();
            await handle.close();
            process.exit(0);
          };
          process.once("SIGINT", shutdown);
          process.once("SIGTERM", shutdown);
        });
      },
    });
  },
};
