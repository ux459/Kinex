import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const website = path.join(root, "Theme", "Website");
const dist = path.join(root, "dist", "website");

test("0.1.8 root layout has no legacy directories", () => {
  for (const dir of ["src", "themes", "design", "examples", "SRC"]) {
    assert.equal(existsSync(path.join(root, dir)), false, `${dir} must be removed`);
  }
  for (const dir of ["CLI", "Theme", "bin", "tests", "docs"]) {
    assert.equal(existsSync(path.join(root, dir)), true, `${dir} must exist`);
  }
  assert.equal(existsSync(path.join(website, "astro.config.mjs")), true);
});

test("package.json mandates astro and 0.1.8", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.1.8");
  assert.ok(pkg.dependencies.astro);
  assert.match(pkg.scripts["build:website"], /astro build/);
});

test("bin entrypoints resolve to CLI", () => {
  const main = readFileSync(path.join(root, "bin", "kinex.js"), "utf8");
  const motion = readFileSync(path.join(root, "bin", "kinex-motion.js"), "utf8");
  assert.match(main, /\.\.\/CLI\/cli\.js/);
  assert.match(main, /\.\.\/CLI\/errors\.js/);
  assert.match(motion, /\.\.\/CLI\/motion\/cli\.js/);
});

test("Astro build output has both locales, K mark and CNAME", () => {
  assert.equal(existsSync(path.join(dist, "index.html")), true);
  assert.equal(existsSync(path.join(dist, "en", "index.html")), true);
  assert.equal(readFileSync(path.join(dist, "CNAME"), "utf8").trim(), "kinex.cobo.zh.kg");
  const html = readFileSync(path.join(dist, "index.html"), "utf8");
  assert.match(html, /k-mark-bg/);
  assert.ok((html.match(/data-kx-section/g) ?? []).length >= 7 * 2);
  assert.match(html, /kinex:snap-off/);
});

test("enhanced scroll hijack implements inputs and four exits", () => {
  const src = readFileSync(path.join(website, "src", "scripts", "scroll-hijack.ts"), "utf8");
  for (const token of [
    "wheel", "touchstart", "touchend", "keydown",
    "Escape", "PageDown", "ArrowDown", "Home", "End",
    "inNestedScroller", "prefers-reduced-motion", "sessionStorage",
    "data-kx-snap-exit", 'a[href^="#"]',
  ]) {
    assert.ok(src.includes(token), `scroll hijack must include ${token}`);
  }
});
