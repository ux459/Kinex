import { existsSync } from "node:fs";
import path from "node:path";
import { KinexError } from "../errors.js";

/**
 * `kinex serve` serves an already-built site the way production would.
 *
 * It is deliberately not `dev`:
 *   - dev builds, watches, and rebuilds on every change (authoring loop);
 *   - serve never writes and never watches; it hands `dist/` to a server that
 *     sends real cache headers and conditional responses, so what you test is
 *     what a CDN would see.
 */
export default {
  id: "command-serve",
  name: "serve command",
  contract: "command",
  apply(ctx) {
    ctx.command({
      name: "serve",
      description:
        "Serve the built site with production caching (no watch, no rebuild)",
      configure(cmd) {
        cmd
          .option("-p, --port <port>", "Port to listen on")
          .option("--host <host>", "Host to bind", "127.0.0.1")
          .option("--dir <dir>", "Directory to serve (defaults to dist/)")
          .option("--build", "Build once before serving")
          .option("--open", "Print the URL for the reader to open")
          .action(async (options) => {
            const server = ctx.resolve("preview-server");
            const configuredPort = ctx.kernel.pluginOptions("serve").port;
            const port = Number(options.port ?? configuredPort ?? 3110);
            if (!Number.isInteger(port) || port < 0 || port > 65535) {
              throw new KinexError(`Invalid port "${options.port}".`);
            }

            const dir = options.dir
              ? path.resolve(ctx.siteDir, options.dir)
              : ctx.paths.dist;

            // Build first: the directory may legitimately not exist yet.
            if (options.build) {
              const started = Date.now();
              const result = await ctx.kernel.build();
              ctx.logger.info(
                `Built ${result.pages.length} pages in ${Date.now() - started}ms`,
              );
            }

            if (!existsSync(dir)) {
              throw new KinexError(
                `Nothing to serve: ${dir} does not exist. Run "kinex build" first or pass --build.`,
              );
            }

            const handle = await server.start({
              dir,
              port,
              host: options.host,
              hooks: ctx.kernel.hooks,
            });
            ctx.logger.info(`Serving ${dir}`);
            ctx.logger.info(`Kinex serve running at ${handle.url}`);
            if (options.open) {
              ctx.logger.info(`Open ${handle.url} in a browser.`);
            }

            let closing = false;
            const shutdown = async () => {
              if (closing) return;
              closing = true;
              const { requests, bytes, notModified, notFound } = handle.stats;
              ctx.logger.info(
                `Served ${requests} requests (${bytes} bytes, ${notModified} not modified, ${notFound} not found)`,
              );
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
