import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");

async function waitForUrl(child, timeoutMs = 20000) {
  let output = "";
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const onData = (chunk) => {
      output += chunk.toString();
      const match = /http:\/\/127\.0\.0\.1:\d+\//.exec(output);
      if (match) {
        child.stdout.off("data", onData);
        child.stderr.off("data", onData);
        resolve(match[0]);
      } else if (Date.now() - started > timeoutMs) {
        reject(new Error(`serve did not report a URL:\n${output}`));
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("exit", (code) => {
      reject(new Error(`serve exited early with ${code}:\n${output}`));
    });
  });
}

async function buildCopy(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-serve-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, "build"], { cwd: dir });
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`build exited ${code}`)),
    );
  });
  return dir;
}

function startServe(cwd) {
  return spawn(process.execPath, [cli, "serve", "--port", "0"], {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

test("serve sends production cache headers and revalidates documents", async (t) => {
  const dir = await buildCopy(t);
  const child = startServe(dir);
  t.after(() => child.kill("SIGKILL"));
  const base = await waitForUrl(child);

  const html = await fetch(base);
  assert.equal(html.status, 200);
  // A document must come back to the server: the build may have changed.
  assert.equal(html.headers.get("cache-control"), "no-cache");
  const etag = html.headers.get("etag");
  assert.ok(etag, "expected an ETag on documents");

  const again = await fetch(base, { headers: { "if-none-match": etag } });
  assert.equal(again.status, 304, "matching ETag must answer 304");

  const asset = await fetch(new URL("/assets/theme.css", base));
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("cache-control"), /immutable/);
  assert.equal(asset.headers.get("accept-ranges"), "bytes");
});

test("serve answers range requests and refuses paths outside the root", async (t) => {
  const dir = await buildCopy(t);
  const child = startServe(dir);
  t.after(() => child.kill("SIGKILL"));
  const base = await waitForUrl(child);

  const partial = await fetch(new URL("/assets/theme.css", base), {
    headers: { range: "bytes=0-99" },
  });
  assert.equal(partial.status, 206);
  assert.equal((await partial.arrayBuffer()).byteLength, 100);
  assert.match(partial.headers.get("content-range"), /^bytes 0-99\//);

  const missing = await fetch(new URL("/definitely-not-here/", base));
  assert.equal(missing.status, 404);

  // The server must never hand back a file above its root.
  const escape = await fetch(new URL("/../package.json", base), {
    headers: { accept: "text/html" },
  });
  assert.ok(
    escape.status === 404 || escape.status === 403,
    `path traversal must not resolve, got ${escape.status}`,
  );
  const body = await escape.text();
  assert.equal(body.includes("\"name\""), false);
});

test("serve refuses to start without a build and says how to fix it", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-empty-serve-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(path.join(exampleSite, "site.json"), path.join(dir, "site.json"));
  await fs.cp(path.join(exampleSite, "content"), path.join(dir, "content"), {
    recursive: true,
  });
  await fs.cp(path.join(exampleSite, "themes"), path.join(dir, "themes"), {
    recursive: true,
  });

  const result = await new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, "serve", "--port", "0"], {
      cwd: dir,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.once("exit", (code) => resolve({ code, output }));
  });

  assert.notEqual(result.code, 0);
  assert.match(result.output, /Nothing to serve/);
  assert.match(result.output, /kinex build/);
});

test("serve --build builds once, then serves without watching", async (t) => {
  const dir = await buildCopy(t);
  await fs.rm(path.join(dir, "dist"), { recursive: true, force: true });

  const child = spawn(process.execPath, [cli, "serve", "--port", "0", "--build"], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => child.kill("SIGKILL"));
  const base = await waitForUrl(child);

  const html = await fetch(base);
  assert.equal(html.status, 200);

  // Touching a source file must not trigger a rebuild: that is `dev`'s job.
  const marker = path.join(dir, "content", "pages", "about.md");
  const before = await fs.readFile(path.join(dir, "dist", "about", "index.html"), "utf8");
  await fs.appendFile(marker, "\n\nA line added while serving.\n");
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const after = await fs.readFile(path.join(dir, "dist", "about", "index.html"), "utf8");
  assert.equal(after, before, "serve must not rebuild on change");
});
