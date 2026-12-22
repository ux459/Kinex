import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  splitDocument,
  joinDocument,
  resolveContentPath,
} from "../src/plugins/content-editor.js";
import { buildFeeds, xmlEscape } from "../src/plugins/site-feeds.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");

async function copySite(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-editor-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  return dir;
}

function build(dir) {
  return spawnSync(process.execPath, [cli, "build"], { cwd: dir, encoding: "utf8" });
}

test("front matter survives a split and rejoin", () => {
  const source = '---\ntitle: "Hello"\ndate: 2026-12-20\n---\n\nBody text.\n';
  const parsed = splitDocument(source);
  assert.match(parsed.frontmatterText, /title: "Hello"/);
  assert.equal(parsed.body.trim(), "Body text.");

  const rejoined = joinDocument({ title: "Hello", date: "2026-12-20" }, "Body text.");
  assert.match(rejoined, /^---\n/);
  assert.match(rejoined, /\ntitle: Hello\n/);
  assert.match(rejoined, /\n---\n\nBody text\.\n$/);

  // A round trip must keep the body byte for byte.
  assert.equal(splitDocument(rejoined).body.trim(), "Body text.");
});

test("a document without front matter is body only", () => {
  const parsed = splitDocument("just text\n");
  assert.equal(parsed.frontmatterText, "");
  assert.equal(parsed.body, "just text\n");
});

test("content paths cannot escape content/", () => {
  const root = "/site/content";
  assert.equal(
    resolveContentPath(root, { section: "posts", slug: "hello" }),
    "/site/content/posts/hello.md",
  );
  assert.equal(
    resolveContentPath(root, { locale: "zh", section: "pages", slug: "about" }),
    "/site/content/zh/pages/about.md",
  );

  const bad = [
    { slug: "../evil" },
    { slug: "Bad Slug" },
    { slug: ".hidden" },
    { section: "secrets" },
    { section: "posts", locale: "../.." },
  ];
  for (const input of bad) {
    assert.throws(
      () => resolveContentPath(root, input),
      /unknown|must be|refusing|locale|section/i,
      JSON.stringify(input),
    );
  }
});

test("XML escaping covers the characters that break a feed", () => {
  assert.equal(xmlEscape(`<a & b> "q" 'r'`), "&lt;a &amp; b&gt; &quot;q&quot; &apos;r&apos;");
  assert.equal(xmlEscape(undefined), "");
});

test("feeds list only real pages, newest post first", () => {
  const pages = [
    { url: "/", kind: "index", slug: "index", title: "Home", date: "" },
    { url: "/posts/", kind: "archive", slug: "archive", title: "Posts", date: "" },
    {
      url: "/posts/old/",
      kind: "post",
      slug: "old",
      title: "Old",
      date: "2026-01-02",
      description: "older",
    },
    {
      url: "/posts/new/",
      kind: "post",
      slug: "new",
      title: "New & shiny",
      date: "2026-12-01",
      description: "newer",
    },
  ];
  const { feed, sitemap, postCount } = buildFeeds({
    siteUrl: "https://example.com",
    title: "Site",
    description: "Desc",
    language: "en",
    pages,
    localePrefix: "",
  });

  assert.equal(postCount, 2);
  assert.match(feed, /<language>en<\/language>/);
  assert.match(feed, /<title>New &amp; shiny<\/title>/);
  assert.match(feed, /<link>https:\/\/example\.com\/posts\/new\/<\/link>/);
  assert.equal(
    feed.indexOf("/posts/new/") < feed.indexOf("/posts/old/"),
    true,
    "newest post comes first",
  );
  assert.match(feed, /<pubDate>.*2026.*<\/pubDate>/);

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locs, [
    "https://example.com/",
    "https://example.com/posts/",
    "https://example.com/posts/old/",
    "https://example.com/posts/new/",
  ]);
  assert.match(sitemap, /<lastmod>2026-12-01<\/lastmod>/);
});

test("a build writes feeds, sitemaps and robots.txt for every locale", async (t) => {
  const dir = await copySite(t);
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);

  for (const file of ["feed.xml", "sitemap.xml", "robots.txt"]) {
    await fs.access(path.join(dir, "dist", file));
  }
  await fs.access(path.join(dir, "dist", "zh", "feed.xml"));
  await fs.access(path.join(dir, "dist", "zh", "sitemap.xml"));

  // Every sitemap entry must correspond to a page that was really written.
  const sitemap = await fs.readFile(path.join(dir, "dist", "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
    match[1].replace("https://example.com", ""),
  );
  assert.ok(locs.length > 0);
  for (const loc of locs) {
    const target = path.join(dir, "dist", loc.replace(/^\//, ""), "index.html");
    await fs.access(target);
  }

  const robots = await fs.readFile(path.join(dir, "dist", "robots.txt"), "utf8");
  assert.match(robots, /^User-agent: \*$/m);
  assert.equal(
    (robots.match(/Sitemap: https:\/\/example\.com\/sitemap\.xml/g) || []).length,
    1,
    "the root sitemap must appear exactly once",
  );
  assert.match(robots, /Sitemap: https:\/\/example\.com\/zh\/sitemap\.xml/);

  // Both languages must advertise their own feed from the page head.
  const english = await fs.readFile(path.join(dir, "dist", "index.html"), "utf8");
  const chinese = await fs.readFile(path.join(dir, "dist", "zh", "index.html"), "utf8");
  assert.match(english, /type="application\/rss\+xml"[^>]*href="\/feed\.xml"/);
  assert.match(chinese, /type="application\/rss\+xml"[^>]*href="\/zh\/feed\.xml"/);
});

test("the engine console lists themes and plugins without touching site.json", async (t) => {
  const dir = await copySite(t);
  const before = await fs.readFile(path.join(dir, "site.json"), "utf8");

  const script = `
    import { createKernel } from ${JSON.stringify(path.join(repoRoot, "src", "kernel.js"))};
    const kernel = await createKernel({ cwd: ${JSON.stringify(dir)} });
    await kernel.boot?.();
    const console_ = kernel.resolve("engine-console");
    const themes = await console_.themes();
    const plugins = await console_.plugins();
    console.log(JSON.stringify({
      themes: themes.map((theme) => ({ id: theme.id, active: theme.active })),
      plugins,
    }));
  `;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: dir,
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);

  const data = JSON.parse(run.stdout.trim().split("\n").pop());
  assert.ok(data.themes.length >= 2, "installed plus built-in themes");
  const active = data.themes.filter((theme) => theme.active);
  assert.equal(active.length, 1, "exactly one theme is active");
  assert.equal(active[0].id, "signal");

  // Listing is read-only.
  assert.equal(await fs.readFile(path.join(dir, "site.json"), "utf8"), before);
});
