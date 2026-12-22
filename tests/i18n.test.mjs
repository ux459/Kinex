import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeSiteConfig } from "../src/site.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");

function runCli(args, cwd) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
  });
}

async function createSiteCopy(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-i18n-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  return dir;
}

test("the example site builds English and Chinese routes with language alternates", async (t) => {
  const dir = await createSiteCopy(t);
  const result = runCli(["build"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built 18 pages/);

  const dist = path.join(dir, "dist");
  const englishHome = await fs.readFile(path.join(dist, "index.html"), "utf8");
  const chineseHome = await fs.readFile(path.join(dist, "zh", "index.html"), "utf8");

  assert.match(englishHome, /<html lang="en">/);
  assert.match(
    englishHome,
    /<title>Kinex — Static sites that show their work\.<\/title>/,
  );
  assert.match(englishHome, /hreflang="zh-Hans" href="\/zh\/"/);
  assert.match(
    englishHome,
    /<a href="\/zh\/" hreflang="zh-Hans" lang="zh-Hans">中文<\/a>/,
  );
  assert.match(englishHome, /<a href="\/motion\/">\s*<span class="menu-index"[^>]*>01<\/span>/);
  assert.match(englishHome, /<span class="menu-label">Motion<\/span>/);
  assert.match(
    englishHome,
    /<script src="\/assets\/motion-director\.js" defer><\/script>/,
  );
  assert.match(englishHome, /class="page-veil"/);

  assert.match(chineseHome, /<html lang="zh-Hans">/);
  assert.match(
    chineseHome,
    /<title>Kinex — 会解释自己的静态网站。<\/title>/,
  );
  assert.match(chineseHome, /<h1 class="hero-title">/);
  assert.match(chineseHome, /会解释自己的/);
  assert.match(chineseHome, /<a href="\/zh\/motion\/">\s*<span class="menu-index"[^>]*>01<\/span>/);
  assert.match(chineseHome, /<span class="menu-label">动效<\/span>/);
  assert.match(
    chineseHome,
    /<a href="\/zh\/" hreflang="zh-Hans" lang="zh-Hans" aria-current="true">中文<\/a>/,
  );
  assert.match(chineseHome, /class="locale-paths"/);
  assert.match(chineseHome, /\/zh\/docs\/#quickstart/);

  const chineseAbout = await fs.readFile(
    path.join(dist, "zh", "about", "index.html"),
    "utf8",
  );
  assert.match(chineseAbout, /<html lang="zh-Hans">/);
  assert.match(chineseAbout, /<h1>关于 Kinex<\/h1>/);
  assert.match(chineseAbout, /<a href="\/about\/" hreflang="en" lang="en">EN<\/a>/);
  assert.match(
    chineseAbout,
    /<link rel="alternate" hreflang="en" href="\/about\/">/,
  );

  const chineseArchive = await fs.readFile(
    path.join(dist, "zh", "posts", "index.html"),
    "utf8",
  );
  assert.match(chineseArchive, /<title>笔记 · Kinex<\/title>/);
  assert.match(chineseArchive, /来自 Kinex 工作台/);

  const chinese404 = await fs.readFile(path.join(dist, "zh", "404.html"), "utf8");
  assert.match(chinese404, /<title>页面未找到 · Kinex<\/title>/);
  assert.match(chinese404, /href="\/zh\/docs\/"/);

  const chineseMotion = await fs.readFile(
    path.join(dist, "zh", "motion", "index.html"),
    "utf8",
  );
  assert.match(chineseMotion, /<script src="\/assets\/kinex\.js" defer><\/script>/);
  assert.match(chineseMotion, /data-kx=/);
  assert.match(chineseMotion, /href="\/zh\/docs\/#quickstart"/);
});

test("missing translations fall back to the locale home", async (t) => {
  const dir = await createSiteCopy(t);
  await fs.rm(path.join(dir, "content", "zh", "pages", "about.md"));
  const result = runCli(["build"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built 17 pages/);

  const englishAbout = await fs.readFile(
    path.join(dir, "dist", "about", "index.html"),
    "utf8",
  );
  assert.match(
    englishAbout,
    /<a href="\/zh\/" hreflang="zh-Hans" lang="zh-Hans">中文<\/a>/,
  );
  assert.match(
    englishAbout,
    /<link rel="alternate" hreflang="zh-Hans" href="\/zh\/">/,
  );
  await assert.rejects(
    fs.access(path.join(dir, "dist", "zh", "about", "index.html")),
  );
});

test("i18n configuration normalizes locales and validates menu labels", () => {
  const config = normalizeSiteConfig({
    title: "Bilingual",
    menu: [
      { label: "Motion", url: "/motion/", labels: { zh: "动效" } },
    ],
    i18n: {
      defaultLocale: "en",
      locales: [
        { code: "en", label: "EN", prefix: "/" },
        { code: "zh", label: "中文", prefix: "/zh/" },
      ],
    },
  });
  assert.equal(config.menu[0].labels.zh, "动效");
  assert.deepEqual(
    config.i18n.locales.map((locale) => [locale.code, locale.prefix]),
    [
      ["en", ""],
      ["zh", "/zh"],
    ],
  );

  assert.throws(
    () => normalizeSiteConfig({ title: "Bilingual", i18n: { locales: [] } }),
    /i18n\.locales/,
  );
  assert.throws(
    () =>
      normalizeSiteConfig({
        title: "Bilingual",
        i18n: {
          locales: [{ code: "en" }, { code: "en" }],
        },
      }),
    /duplicate locale code/,
  );
  assert.throws(
    () =>
      normalizeSiteConfig({
        title: "Bilingual",
        i18n: {
          locales: [{ code: "en", prefix: "" }, { code: "zh", prefix: "" }],
        },
      }),
    /duplicate i18n locale prefix/,
  );
  assert.throws(
    () =>
      normalizeSiteConfig({
        title: "Bilingual",
        menu: [{ label: "About", url: "/about/", labels: { zh: "关于" } }],
      }),
    /requires "i18n"/,
  );
  assert.throws(
    () =>
      normalizeSiteConfig({
        title: "Bilingual",
        menu: [
          {
            label: "About",
            url: "/about/",
            labels: { fr: "À propos" },
          },
        ],
        i18n: { locales: [{ code: "en" }, { code: "zh" }] },
      }),
    /unknown locale "fr"/,
  );
});
