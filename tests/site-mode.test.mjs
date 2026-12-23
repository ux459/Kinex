import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const bin = path.join(root, "bin", "kinex.js");
const motionBin = path.join(root, "bin", "kinex-motion.js");

function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: "utf8" });
}

function createSite() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kinex-site-"));
  fs.mkdirSync(path.join(dir, "content", "posts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "themes", "test-theme", "layouts"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "site.json"),
    JSON.stringify({
      title: "Kernel site",
      description: "A site that must build without Astro",
      language: "en",
      theme: "test-theme",
      url: "https://example.com",
    }),
  );
  fs.writeFileSync(
    path.join(dir, "themes", "test-theme", "theme.json"),
    JSON.stringify({ id: "test-theme", name: "Test theme", version: "0.1.0" }),
  );
  for (const layout of ["base", "index", "archive", "post", "page", "404"]) {
    fs.writeFileSync(
      path.join(dir, "themes", "test-theme", "layouts", `${layout}.html`),
      `<!doctype html><html><head><title>{{ page.title }}</title></head><body><main>{{ content }}</main></body></html>`,
    );
  }
  fs.writeFileSync(
    path.join(dir, "themes", "test-theme", "layouts", "post.html"),
    "<article><h1>{{ page.title }}</h1>{{ page.content }}</article>",
  );
  fs.writeFileSync(
    path.join(dir, "themes", "test-theme", "layouts", "index.html"),
    "<h1>{{ site.title }}</h1>",
  );
  fs.writeFileSync(
    path.join(dir, "content", "posts", "hello.md"),
    [
      "---",
      "title: Hello",
      "date: 2026-01-01",
      "---",
      "Body text.",
      "",
      '<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1200">',
      '  <div class="kx-motion-stage">',
      '    <div class="kx-node kx-node--source" id="a"><span class="kx-node-title">A</span></div>',
      '    <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '    <div class="kx-node kx-node--target" id="b"><span class="kx-node-title">B</span></div>',
      "  </div>",
      '  <figcaption class="kx-caption">Cause.</figcaption>',
      "</figure>",
      "",
    ].join("\n"),
  );
  return dir;
}

test("site mode uses the kernel and injects the motion runtime", () => {
  const dir = createSite();
  try {
    const result = run(process.execPath, [bin, "build"], dir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /Built \d+ pages into/);

    const post = fs.readFileSync(path.join(dir, "dist", "posts", "hello", "index.html"), "utf8");
    assert.match(post, /data-kx="cause"/);
    assert.match(post, /\/assets\/kinex\.js/);
    assert.match(post, /\/assets\/explain-motion\.css/);

    for (const file of ["kinex.js", "explain-motion.css", "motion-director.js", "motion-director.css"]) {
      assert.equal(
        fs.existsSync(path.join(dir, "dist", "assets", file)),
        true,
        `expected injected asset ${file}`,
      );
    }
    // The Astro website builder must not have been invoked.
    assert.equal(fs.existsSync(path.join(dir, "dist", "website")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("standalone motion validation needs no site or website", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kinex-motion-"));
  try {
    const spec = {
      title: "One expiry",
      figures: [
        {
          primitive: "cause",
          from: "expire",
          to: "miss",
          caption: "One expiry releases many misses.",
          nodes: [
            { id: "expire", title: "Hot key expires" },
            { id: "miss", title: "100,000 misses" },
          ],
        },
      ],
    };
    fs.writeFileSync(path.join(dir, "motion.json"), JSON.stringify(spec));
    const result = run(process.execPath, [motionBin, "validate", "motion.json"], dir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI exposes the explicit website command separate from site commands", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kinex-cli-"));
  try {
    const help = run(process.execPath, [bin, "--help"], dir);
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /website/);
    assert.match(help.stdout, /解释动效|motion/i);
    const missing = run(process.execPath, [bin, "serve"], dir);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /site\.json/);
    const build = run(process.execPath, [bin, "build"], dir);
    assert.notEqual(build.status, 0);
    assert.match(build.stderr, /site\.json/);
    assert.match(build.stderr, /kinex website build/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("motion plugins resolve the real runtime directory", () => {
  const runtime = path.join(root, "Theme", "Website", "src", "runtime");
  for (const plugin of ["explain-motion.js", "motion-director.js", "build-report.js"]) {
    const source = fs.readFileSync(path.join(root, "CLI", "plugins", plugin), "utf8");
    assert.match(source, /\.\.\/\.\.\/Theme\/Website\/src\/runtime/, `${plugin} runtime path`);
    assert.doesNotMatch(source, /path\.resolve\(here, "\.\.\/runtime"\)/, `${plugin} stale path`);
  }
  for (const file of ["kinex.js", "explain-motion.css", "motion-director.js", "motion-director.css"]) {
    assert.equal(fs.existsSync(path.join(runtime, file)), true, `runtime/${file}`);
  }
});
