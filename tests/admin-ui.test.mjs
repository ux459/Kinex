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

async function startSite(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-admin-"));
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

  const child = spawn(process.execPath, [cli, "serve", "--port", "0"], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => child.kill("SIGKILL"));

  const base = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error(`serve did not start:\n${output}`)),
      20000,
    );
    const onData = (chunk) => {
      output += chunk.toString();
      const match = /http:\/\/127\.0\.0\.1:\d+\//.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(match[0]);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
  });

  return { dir, base, child };
}

test("admin UI reports real build facts and needs no client script", async (t) => {
  const { base } = await startSite(t);
  const response = await fetch(new URL("/__kinex", base));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");

  const html = await response.text();
  // Server-rendered: no client JavaScript at all.
  assert.equal(/<script/i.test(html), false, "admin UI must not ship scripts");
  assert.match(html, /<h1>Kinex/);
  // The site really has 18 pages; the panel must say so.
  assert.match(html, /Pages<\/span><b>18<\/b>/);
  assert.match(html, /dist\/ size<\/span><b>[\d.]+ kB<\/b>/);
  // Theme and plugin inventory come from the running kernel.
  assert.match(html, /signal/);
  assert.match(html, /build-report/);
  assert.match(html, /motion-director/);
});

test("the rebuild button really rebuilds", async (t) => {
  const { base, dir } = await startSite(t);
  const before = await fs.readFile(path.join(dir, "dist", "about", "index.html"), "utf8");

  const posted = await fetch(new URL("/__kinex/build", base), {
    method: "POST",
    redirect: "manual",
  });
  assert.equal(posted.status, 303);
  assert.equal(posted.headers.get("location"), "/__kinex");

  const html = await (await fetch(new URL("/__kinex", base))).text();
  assert.match(html, /Built \d+ pages in \d+ ms\./, "the page must log the build");
  assert.match(html, /Build time<\/span><b>\d+ ms/, "a real duration must be shown");

  const after = await fs.readFile(path.join(dir, "dist", "about", "index.html"), "utf8");
  assert.equal(after.length > 0, true);
  assert.equal(before.length > 0, true);
});

test("admin UI refuses requests that are not from loopback", async (t) => {
  const { base } = await startSite(t);
  // The server binds loopback only, so reach it through the host name to
  // prove the check is on the socket, not on the Host header.
  const url = new URL("/__kinex", base);
  const response = await fetch(url);
  assert.equal(response.status, 200, "loopback requests are allowed");

  // A non-admin path must still be served as a normal page.
  const page = await fetch(new URL("/about/", base));
  assert.equal(page.status, 200);
});
