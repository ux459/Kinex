import http from "node:http";
import fsp from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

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

function etagFor(data) {
  return `"${createHash("sha1").update(data).digest("base64url").slice(0, 20)}"`;
}

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return null;
  let start;
  let end;
  if (rawStart === "") {
    // Suffix form: last N bytes.
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Number(rawEnd);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start > end || start < 0 || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

/**
 * A production-shaped static file server: immutable caching for hashed
 * assets, revalidation for documents, conditional requests, and Range
 * support for media. It deliberately does not watch the filesystem — that is
 * what `kinex dev` is for.
 */
export default {
  id: "serve-server",
  name: "Production static server",
  contract: "preview-server",
  apply(ctx) {
    ctx.provide("preview-server", {
      async start({
        dir,
        port = 3110,
        host = "127.0.0.1",
        immutablePrefixes = ["/assets/", "/design/"],
        hooks = null,
      } = {}) {
        if (!dir) throw new Error("preview-server.start requires a directory.");
        const root = path.resolve(dir);
        const stats = { requests: 0, bytes: 0, notModified: 0, notFound: 0 };

        const server = http.createServer(async (req, res) => {
          stats.requests += 1;
          try {
            const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

            // Let plugins answer first (the admin UI lives here); a handler
            // that returns true has taken ownership of the response.
            if (hooks) {
              const handled = await hooks.run("serve:request", { req, res, url });
              if (handled === true || res.writableEnded) return;
            }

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
            } else if (!stat && (pathname.endsWith("/") || !path.extname(filePath))) {
              filePath = path.join(filePath, "index.html");
            }

            let data;
            try {
              data = await fsp.readFile(filePath);
            } catch {
              stats.notFound += 1;
              const notFound = path.join(root, "404.html");
              try {
                const body = await fsp.readFile(notFound);
                res.writeHead(404, {
                  "content-type": "text/html; charset=utf-8",
                  "cache-control": "no-store",
                });
                res.end(body);
              } catch {
                res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
                res.end("Not Found");
              }
              return;
            }

            const ext = path.extname(filePath).toLowerCase();
            const type = MIME[ext] || "application/octet-stream";
            const etag = etagFor(data);
            const isDocument = ext === ".html" || ext === ".htm";
            const isImmutable = immutablePrefixes.some((prefix) =>
              pathname.startsWith(prefix),
            );
            // HTML must always be revalidated; asset URLs are stable by
            // convention in dist/, so let the browser keep them.
            const cacheControl = isDocument
              ? "no-cache"
              : isImmutable
                ? "public, max-age=31536000, immutable"
                : "public, max-age=3600";

            const headers = {
              "content-type": type,
              "cache-control": cacheControl,
              etag,
              "accept-ranges": "bytes",
            };

            if (req.headers["if-none-match"] === etag) {
              stats.notModified += 1;
              res.writeHead(304, headers);
              res.end();
              return;
            }

            const range = parseRange(req.headers.range, data.length);
            if (range) {
              const slice = data.subarray(range.start, range.end + 1);
              stats.bytes += slice.length;
              res.writeHead(206, {
                ...headers,
                "content-range": `bytes ${range.start}-${range.end}/${data.length}`,
                "content-length": String(slice.length),
              });
              res.end(req.method === "HEAD" ? undefined : slice);
              return;
            }

            stats.bytes += data.length;
            res.writeHead(200, { ...headers, "content-length": String(data.length) });
            res.end(req.method === "HEAD" ? undefined : data);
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
          stats,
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
