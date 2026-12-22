import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-site-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.cp(exampleSite, dir, {
    recursive: true,
    filter: (source) => !source.endsWith(`${path.sep}dist`),
  });
  return dir;
}

async function editSiteJson(dir, mutate) {
  const file = path.join(dir, "site.json");
  const raw = JSON.parse(await fs.readFile(file, "utf8"));
  mutate(raw);
  await fs.writeFile(file, JSON.stringify(raw, null, 2) + "\n");
}

test("builds the example site into static HTML", async (t) => {
  const dir = await createSiteCopy(t);
  const result = runCli(["build"], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Built 18 pages/);

  const dist = path.join(dir, "dist");
  const index = await fs.readFile(path.join(dist, "index.html"), "utf8");
  assert.match(index, /<title>Kinex — Static sites that show their work\.<\/title>/);
  assert.match(index, /Static sites that show their work\./);
  assert.match(index, /href="\/posts\/the-cache-stampede\/"/);
  assert.match(index, /href="\/about\/"/);

  const post = await fs.readFile(
    path.join(dist, "posts", "the-cache-stampede", "index.html"),
    "utf8",
  );
  assert.match(post, /<table>[\s\S]*<\/table>/);
  assert.match(post, /class="task-list-item"/);
  assert.match(post, /<pre><code class="language-js">/);
  assert.match(post, /<blockquote>/);
  assert.match(post, /rel="icon" href="\/favicon\.svg"/);

  assert.ok(existsSync(path.join(dist, "posts", "index.html")));
  assert.ok(existsSync(path.join(dist, "about", "index.html")));
  assert.ok(existsSync(path.join(dist, "motion", "index.html")));
  assert.ok(existsSync(path.join(dist, "ai", "index.html")));
  assert.ok(existsSync(path.join(dist, "docs", "index.html")));
  assert.ok(existsSync(path.join(dist, "404.html")));
  assert.ok(existsSync(path.join(dist, "design", "tokens.css")));
  assert.ok(existsSync(path.join(dist, "design", "base.css")));
  assert.ok(existsSync(path.join(dist, "assets", "theme.css")));
  assert.ok(existsSync(path.join(dist, "favicon.svg")));
  assert.match(index, /<script src="\/assets\/kinex\.js" defer><\/script>/);
  assert.match(index, /href="\/assets\/explain-motion\.css"/);
  assert.match(index, /data-kx="flow"/);
});

test("lists themes and plugins", async (t) => {
  const dir = await createSiteCopy(t);
  const themes = runCli(["theme", "list"], dir);
  assert.equal(themes.status, 0, themes.stderr);
  assert.match(themes.stdout, /\* signal .*Kinex Signal/);
  assert.match(themes.stdout, /^\s+default .*Kinex Default \(built-in\)/m);
  assert.match(themes.stdout, /^\s+paper .*Kinex Paper \(built-in\)/m);

  const plugins = runCli(["plugin", "list"], dir);
  assert.equal(plugins.status, 0, plugins.stderr);
  assert.match(plugins.stdout, /on\s+markdown-gfm\s+\[markdown\]\s+\(official\)/);
  assert.match(plugins.stdout, /on\s+theme-default/);
});

test("fails clearly when a required contract is disabled", async (t) => {
  const dir = await createSiteCopy(t);
  await editSiteJson(dir, (raw) => {
    raw.plugins = { ...(raw.plugins || {}), "markdown-gfm": false };
  });
  const result = runCli(["build"], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No plugin provides the "markdown" contract/);
});

test("fails clearly outside a site project", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-empty-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const result = runCli(["build"], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No site\.json found/);
});

test("theme add installs a theme and theme use switches to it", async (t) => {
  const dir = await createSiteCopy(t);
  const sourceTheme = path.join(dir, "paper-theme");
  await fs.cp(path.join(repoRoot, "themes", "default"), sourceTheme, {
    recursive: true,
  });
  const manifestFile = path.join(sourceTheme, "theme.json");
  const manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
  manifest.id = "paper";
  manifest.name = "Paper";
  await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
  const baseFile = path.join(sourceTheme, "layouts", "base.html");
  const base = await fs.readFile(baseFile, "utf8");
  await fs.writeFile(
    baseFile,
    base.replace(
      "</head>",
      '  <meta name="kx-theme" content="{{ theme.id }}">\n</head>',
    ),
  );

  const add = runCli(["theme", "add", sourceTheme], dir);
  assert.equal(add.status, 0, add.stderr);
  assert.ok(existsSync(path.join(dir, "themes", "paper", "theme.json")));

  const use = runCli(["theme", "use", "paper"], dir);
  assert.equal(use.status, 0, use.stderr);
  const raw = JSON.parse(await fs.readFile(path.join(dir, "site.json"), "utf8"));
  assert.equal(raw.theme, "paper");

  const build = runCli(["build"], dir);
  assert.equal(build.status, 0, build.stderr);
  const index = await fs.readFile(path.join(dir, "dist", "index.html"), "utf8");
  assert.match(index, /<meta name="kx-theme" content="paper">/);
});

test("site plugins load through the same contract and hook interface", async (t) => {
  const dir = await createSiteCopy(t);
  const pluginDir = path.join(dir, "plugins", "banner");
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.writeFile(
    path.join(pluginDir, "plugin.json"),
    JSON.stringify(
      {
        id: "banner",
        name: "Banner transform",
        contract: "content-transform",
        entry: "index.js",
      },
      null,
      2,
    ),
  );
  await fs.writeFile(
    path.join(pluginDir, "index.js"),
    [
      "export default function apply(ctx) {",
      '  ctx.hooks.on("content:transform", (entry) => {',
      '    if (entry.kind === "post") {',
      '      entry.frontmatter.summary = "Plugin added: " + (entry.frontmatter.summary || "");',
      "    }",
      "    return entry;",
      "  });",
      "}",
      "",
    ].join("\n"),
  );

  const list = runCli(["plugin", "list"], dir);
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /on\s+banner\s+\[content-transform\]\s+\(site\)/);

  const build = runCli(["build"], dir);
  assert.equal(build.status, 0, build.stderr);
  const post = await fs.readFile(
    path.join(dir, "dist", "posts", "the-cache-stampede", "index.html"),
    "utf8",
  );
  assert.match(post, /Plugin added: One hot key expires/);
});

test("dev server serves the built site and shuts down on SIGINT", async (t) => {
  const dir = await createSiteCopy(t);
  const child = spawn(process.execPath, [cli, "dev", "--port", "0"], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => {
    if (child.exitCode === null) child.kill("SIGKILL");
  });

  const url = await new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`dev server did not start. stdout=${stdout} stderr=${stderr}`));
    }, 10000);
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const match = stdout.match(/running at (http:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`dev server exited early with code ${code}: ${stderr}`));
    });
  });

  const home = await fetch(url);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Static sites that show their work\./);

  const missing = await fetch(new URL("/does-not-exist", url));
  assert.equal(missing.status, 404);

  child.kill("SIGINT");
  const exitCode = await new Promise((resolve) =>
    child.once("exit", (code) => resolve(code)),
  );
  assert.equal(exitCode, 0);
});
