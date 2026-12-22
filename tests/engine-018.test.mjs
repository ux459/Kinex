import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertAstroBuilder } from "../CLI/astro-builder.js";
import { parseDsl, compileDsl } from "../CLI/dsl.js";
import { listSkills, listMcpTools, phpGatewayState } from "../CLI/engine.js";
import { createP2pManifest, diffManifests } from "../CLI/p2p.js";
import { definePlugin, validateManifest, createPluginContext, CONTRACTS } from "../CLI/sdk.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("0.1.8 强制 Astro 构建器与整洁目录", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "0.1.8");
  assert.ok(pkg.dependencies.astro);
  assert.match(pkg.scripts["build:website"], /astro build --root Theme\/Website/);
  const builder = assertAstroBuilder();
  assert.equal(builder.websiteRoot, path.join(root, "Theme/Website"));
  for (const old of ["src", "themes", "design", "examples"]) {
    assert.equal(fs.existsSync(path.join(root, old)), false, `旧目录 ${old} 应已移除`);
  }
});

test("Astro Website 双语输出、K 标识与增强滚动劫持", () => {
  const base = read("Theme/Website/src/layouts/Base.astro");
  const zh = read("Theme/Website/src/pages/index.astro");
  const en = read("Theme/Website/src/pages/en/index.astro");
  assert.match(base, /KMark/);
  assert.match(base, /data-kx-snap-exit/);
  assert.match(zh, /SectionGlyph/);
  assert.match(en, /SectionGlyph/);
  const copy = read("Theme/Website/src/data/site.ts");
  assert.match(copy, /Kinex/);
  assert.match(copy, /kinex\.cobo\.zh\.kg/);
  const hijack = read("Theme/Website/src/scripts/scroll-hijack.ts");
  for (const token of [
    "sessionStorage", "Escape", "prefers-reduced-motion", "data-kx-snap-free",
    "PageDown", "Home", "requestAnimationFrame",
  ]) assert.ok(hijack.includes(token), `滚动劫持缺少 ${token}`);
  assert.equal(read("Theme/Website/public/CNAME").trim(), "kinex.cobo.zh.kg");
});

test("文档中英并存与 K 派生 SVG 装饰", () => {
  for (const name of ["THEMES", "ARCHITECTURE", "EXPLAIN-MOTION", "MOTION-AI", "MOTION-LAYER"]) {
    assert.ok(fs.existsSync(path.join(root, `docs/${name}.md`)), `${name}.md 英文原件`);
    assert.ok(fs.existsSync(path.join(root, `docs/${name}.zh.md`)), `${name}.zh.md 中文版`);
    assert.match(read(`docs/${name}.zh.md`), /k-divider\.svg/);
  }
  assert.ok(fs.existsSync(path.join(root, "docs/research/explanation-layer.zh.md")));
  for (const glyph of ["k-section", "k-divider", "k-orbit", "k-spark", "k-flow", "k-layer", "k-link", "k-tool"]) {
    const svg = read(`docs/assets/${glyph}.svg`);
    assert.match(svg, /<svg\b/);
  }
  assert.match(read("docs/assets/architecture.svg"), /Kinex K 标识/);
  assert.match(read("docs/assets/architecture.en.svg"), /Kinex K 标识/);
});

test("DSL 解析、语义校验与 Astro 编译", () => {
  const valid = [
    "kinex 0.1.8",
    "@locale zh",
    "@section hero { glyph: k }",
    "  title: 静态站点",
    "  point: Astro 强制构建",
    "  motion: cause from=a to=b duration=1200",
    "@data docs { source: docs/*.zh.md, locale: zh }",
  ].join("\n");
  const parsed = parseDsl(valid);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.document.sections[0].glyph, "k");
  assert.equal(parsed.document.sections[0].motion.duration, "1200");
  assert.equal(parsed.document.data[0].source, "docs/*.zh.md");
  const compiled = compileDsl(valid);
  assert.equal(compiled.ok, true);
  assert.match(compiled.output, /export const sections =/);

  const bad = parseDsl("@section a { glyph: nope }\n  title: x\n");
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.code === "E_INVALID_GLYPH"));
  const dup = parseDsl("@section a\n  title: x\n@section a\n  title: y\n");
  assert.ok(dup.errors.some((e) => e.code === "E_DUPLICATE_ID"));
});

test("引擎 Skill / MCP / 可选 PHP 网关", () => {
  assert.ok(listSkills().some((s) => s.id === "astro-build"));
  const tools = listMcpTools().map((t) => t.name);
  assert.ok(tools.includes("kinex_motion_validate"));
  assert.ok(tools.includes("kinex_skill_list"));
  const php = phpGatewayState();
  assert.equal(php.required, false);
  assert.equal(php.enabled, false);
});

test("插件 SDK 契约与上下文", () => {
  assert.ok(CONTRACTS["p2p-manifest"]);
  const plugin = definePlugin({
    id: "demo-plugin", name: "Demo", version: "1.0.0",
    contract: "dsl-compiler", apply() {},
  });
  assert.equal(plugin.id, "demo-plugin");
  assert.throws(() => definePlugin({ id: "X", name: "", version: "", contract: "nope" }));
  const ctx = createPluginContext();
  ctx.provide("dsl-compiler", { compile: () => "ok" });
  assert.equal(ctx.require("dsl-compiler").compile(), "ok");
  assert.throws(() => ctx.provide("unknown", {}));
  ctx.on("build", (x) => x + 1);
  assert.deepEqual(ctx.dispatch("build", 1), [2]);
  assert.equal(validateManifest({}).length > 0, true);
});

test("P2P 内容寻址清单与差异比较", async () => {
  const dir = fs.mkdtempSync("/tmp/kx-p2p-");
  fs.writeFileSync(path.join(dir, "index.html"), "<h1>ok</h1>");
  const manifest = await createP2pManifest(dir);
  assert.equal(manifest.count, 1);
  assert.equal(manifest.files[0].sha256.length, 64);
  assert.equal(diffManifests(manifest, manifest).equal, true);
  const remote = structuredClone(manifest);
  remote.files[0].sha256 = "0".repeat(64);
  assert.equal(diffManifests(manifest, remote).changed.length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
