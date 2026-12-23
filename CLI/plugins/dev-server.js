import http from "node:http";
import fsp from "node:fs/promises";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

export default {
  id: "dev-server",
  name: "Static dev server",
  contract: "server",
  apply(ctx) {
    ctx.provide("server", {
      async start({ dir, port = 3100, host = "127.0.0.1" } = {}) {
        if (!dir) throw new Error("server.start requires a directory.");
        const root = path.resolve(dir);

        const server = http.createServer(async (req, res) => {
          try {
            const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
            let pathname;
            try {
              pathname = decodeURIComponent(url.pathname);
            } catch {
              res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
              res.end("Bad Request");
              return;
            }
            const relative = pathname.replace(/^\/+/, "");
            let filePath = path.resolve(root, relative);
            if (filePath !== root && !filePath.startsWith(root + path.sep)) {
              res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
              res.end("Forbidden");
              return;
            }
            let stat = null;
            try {
              stat = await fsp.stat(filePath);
            } catch {
              stat = null;
            }
            if (stat && stat.isDirectory()) {
              filePath = path.join(filePath, "index.html");
            } else if (!stat && pathname.endsWith("/")) {
              filePath = path.join(filePath, "index.html");
            } else if (!stat && !path.extname(filePath)) {
              filePath = path.join(filePath, "index.html");
            }
            let data;
            try {
              data = await fsp.readFile(filePath);
            } catch {
              const notFound = path.join(root, "404.html");
              try {
                const body = await fsp.readFile(notFound);
                res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
                res.end(body);
              } catch {
                res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
                res.end("<!doctype html><h1>404 Not Found</h1>");
              }
              return;
            }
            const type = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
            res.writeHead(200, {
              "content-type": type,
              "cache-control": "no-store",
            });
            res.end(data);
          } catch {
            res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
            res.end("Internal Server Error");
          }
        });

        await new Promise((resolve, reject) => {
          server.once("error", reject);
          server.listen(port, host, resolve);
        });

        const address = server.address();
        const actualPort = typeof address === "object" && address ? address.port : port;
        return {
          server,
          host,
          port: actualPort,
          url: `http://${host}:${actualPort}/`,
          close: () =>
            new Promise((resolve) => {
              server.closeAllConnections?.();
              server.close(() => resolve());
            }),
        };
      },
    });
  },
};
