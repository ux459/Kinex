import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { Window } from "happy-dom";

const root = path.resolve(import.meta.dirname, "..");
const website = path.join(root, "Theme", "Website");
const dist = path.join(root, "dist", "website");
const routes = [
  "index.html",
  "docs/index.html",
  "motion/index.html",
  "en/index.html",
  "en/docs/index.html",
  "en/motion/index.html",
];

function readDist(route) {
  return readFileSync(path.join(dist, route), "utf8");
}

function assetFrom(html, extension) {
  const match = html.match(new RegExp(`/_astro/[^"]+\\.${extension}`));
  assert.ok(match, `expected a .${extension} asset reference`);
  return readFileSync(path.join(dist, match[0].slice(1)), "utf8");
}

test("0.1.8 root layout has no legacy directories", () => {
  for (const dir of ["src", "themes", "design", "examples", "SRC"]) {
    assert.equal(existsSync(path.join(root, dir)), false, `${dir} must be removed`);
  }
  for (const dir of ["CLI", "Theme", "bin", "tests", "docs"]) {
    assert.equal(existsSync(path.join(root, dir)), true, `${dir} must exist`);
  }
  assert.equal(existsSync(path.join(website, "astro.config.mjs")), true);
});

test("package.json pins 0.1.8 and the explicit website build", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(pkg.version, "0.1.8");
  assert.ok(pkg.dependencies.astro);
  assert.match(pkg.scripts["build:website"], /astro build --root Theme\/Website/);
  assert.doesNotMatch(pkg.description, /Astro-mandated/);
});

test("bin entrypoints resolve to CLI", () => {
  const main = readFileSync(path.join(root, "bin", "kinex.js"), "utf8");
  const motion = readFileSync(path.join(root, "bin", "kinex-motion.js"), "utf8");
  assert.match(main, /\.\.\/CLI\/cli\.js/);
  assert.match(main, /\.\.\/CLI\/errors\.js/);
  assert.match(motion, /\.\.\/CLI\/motion\/cli\.js/);
});

test("source layout loads the real Kinex motion runtime and styles", () => {
  const base = readFileSync(path.join(website, "src", "layouts", "Base.astro"), "utf8");
  assert.match(base, /runtime\/kinex\.js/);
  assert.match(base, /runtime\/explain-motion\.css/);
  assert.match(base, /KMark/);
  assert.match(base, /site-footer/);
  assert.match(base, /site-nav-link/);
  assert.match(base, /data-kx-snap-exit/);
  assert.match(base, /data-kx-snap-target/);
  const copy = readFileSync(path.join(website, "src", "data", "site.ts"), "utf8");
  assert.match(copy, /kinex\.cobo\.zh\.kg/);
  assert.match(copy, /github\.com\/ux459\/Kinex/);
  assert.match(copy, /npmjs\.com\/package\/kinex/);
});

test("Astro build output is a multi-page bilingual site with real motion", () => {
  for (const route of routes) {
    assert.equal(existsSync(path.join(dist, route)), true, `${route} must be built`);
  }
  assert.equal(readFileSync(path.join(dist, "CNAME"), "utf8").trim(), "kinex.cobo.zh.kg");

  const home = readDist("index.html");
  assert.match(home, /k-mark-bg/);
  assert.match(home, /class="site-footer"/);
  assert.match(home, /href="\/docs\/"/);
  assert.match(home, /href="\/motion\/"/);
  assert.match(home, /data-kx="cause"/);
  assert.match(home, /data-kx="flow"/);
  assert.match(home, /data-kx="aggregate"/);
  assert.doesNotMatch(home, /SRC\//);
  assert.match(home, /hreflang="en"/);

  const docs = readDist("docs/index.html");
  assert.match(docs, /class="docs-nav"/);
  assert.match(docs, /kinex website build/);
  assert.match(docs, /class="site-footer"/);

  const motion = readDist("motion/index.html");
  assert.ok((motion.match(/data-kx-section/g) ?? []).length >= 4);
  assert.match(motion, /class="section-rail"/);
  assert.match(motion, /data-kx="cause"/);

  const en = readDist("en/index.html");
  assert.match(en, /hreflang="zh"/);
  assert.match(en, /href="\/en\/docs\/"/);

  const js = assetFrom(home, "js");
  assert.match(js, /KinexMotion/);
  assert.match(js, /kinex:snap-off/);
  assert.match(js, /data-kx-snap-exit/);

  const css = assetFrom(home, "css");
  assert.match(css, /kx-motion/);
  assert.match(css, /--paper-2/);
});

test("every built motion figure validates against the browser runtime", async () => {
  const runtime = readFileSync(path.join(website, "src", "runtime", "kinex.js"), "utf8");
  let total = 0;
  for (const route of routes) {
    const html = readDist(route);
    const figures = html.match(/<figure[\s\S]*?<\/figure>/g) ?? [];
    if (figures.length === 0) continue;
    const window = new Window({ url: "https://example.com/" });
    window.document.body.innerHTML = figures.join("\n");
    window.eval(runtime);
    const containers = [...window.document.querySelectorAll("[data-kx]")];
    assert.equal(containers.length, figures.length, `${route} figures`);
    for (const container of containers) {
      const spec = window.KinexMotion.inspect(container);
      assert.equal(spec.ok, true, `${route}: ${spec.errors.join("; ")}`);
      assert.notEqual(container.getAttribute("data-kx-state"), "invalid");
    }
    total += containers.length;
    await window.happyDOM.close();
  }
  assert.ok(total >= 14, `expected at least 14 real motion figures, got ${total}`);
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
