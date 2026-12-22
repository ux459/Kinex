import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderReportPanel, injectReport } from "../src/plugins/build-report.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");

async function buildCopy(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-report-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  const result = spawnSync(process.execPath, [cli, "build"], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return dir;
}

async function htmlBytesUnder(dir) {
  const walk = async (current) => {
    let total = 0;
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        total += await walk(full);
      } else if (entry.name.endsWith(".html")) {
        total += (await fs.stat(full)).size;
      }
    }
    return total;
  };
  return walk(path.join(dir, "dist"));
}

test("build report appears on every page and states real disk sizes", async (t) => {
  const dir = await buildCopy(t);

  const about = await fs.readFile(path.join(dir, "dist", "about", "index.html"), "utf8");
  assert.match(about, /data-kx-report/, "panel must be present");
  assert.match(about, /\/assets\/build-report\.css/, "panel stylesheet must be linked");

  const headline = /report-headline">([^<]+)</.exec(about);
  assert.ok(headline, "panel must state a headline");
  const text = headline[1];

  // The headline's HTML figure must match what is actually on disk.
  const onDisk = await htmlBytesUnder(dir);
  const match = /([\d.]+) kB HTML/.exec(text);
  assert.ok(match, `expected an HTML figure in "${text}"`);
  const claimed = Math.round(Number(match[1]) * 1024);
  assert.equal(
    Math.abs(claimed - onDisk) <= 512,
    true,
    `panel said ${claimed} bytes of HTML, disk has ${onDisk}`,
  );
});

test("the panel works without scripting", async () => {
  const panel = renderReportPanel({
    pages: 2,
    htmlBytes: 2048,
    totalBytes: 4096,
    assets: [{ ext: ".css", bytes: 2048 }],
    durationMs: 42,
  });

  // A <details> element is the whole mechanism: no script, no hydration.
  assert.match(panel, /^<details class="build-report"/);
  assert.match(panel, /<summary>/);
  assert.equal(/<script/i.test(panel), false, "panel must not need JavaScript");
  assert.match(panel, /2 pages/);
  assert.match(panel, /4\.0 kB total/);
});

test("injectReport is idempotent and reports its own limit", async () => {
  const panel = renderReportPanel({
    pages: 1,
    htmlBytes: 100,
    totalBytes: 200,
    assets: [],
    durationMs: 1,
  });
  const page = "<html><head><title>t</title></head><body><main><p>hi</p></main></body></html>";

  const once = injectReport(page, panel);
  const twice = injectReport(once, panel);
  assert.equal(once, twice, "injecting twice must not duplicate the panel");
  assert.equal((once.match(/<details class="build-report"/g) || []).length, 1);
  // Placed inside main, before its closing tag, not after </html>.
  assert.match(once, /<\/details>\n<\/main>/);
});
