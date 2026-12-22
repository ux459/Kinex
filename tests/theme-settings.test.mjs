import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  engineSatisfies,
  settingProblem,
  validateThemeManifest,
} from "../src/plugins/theme-default.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const cli = path.join(repoRoot, "bin", "kinex.js");
const exampleSite = path.join(repoRoot, "examples", "blog");

async function copySite(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kinex-theme-"));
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

test("engine ranges are compared the way themes declare them", () => {
  const cases = [
    ["^0.1.3", "0.1.3", true],
    ["^0.1.3", "0.1.9", true],
    ["^0.1.3", "0.2.0", false],
    ["^0.1.3", "1.0.0", false],
    ["~0.1.3", "0.1.7", true],
    ["~0.1.3", "0.2.0", false],
    [">=0.1.0", "0.1.3", true],
    [">=0.9.0", "0.1.3", false],
    [">=0.1.0 <0.3.0", "0.1.3", true],
    [">=0.1.0 <0.2.0", "0.1.3", true],
    ["*", "0.1.3", true],
    ["0.1.3", "0.1.3", true],
    ["0.1.3", "0.1.4", false],
  ];
  for (const [range, version, expected] of cases) {
    assert.equal(
      engineSatisfies(range, version),
      expected,
      `${range} vs ${version}`,
    );
  }
});

test("declared setting types are enforced", () => {
  assert.equal(settingProblem({ type: "color" }, "#FF3B1F"), null);
  assert.match(settingProblem({ type: "color" }, "red"), /hex colour/);
  assert.match(settingProblem({ type: "color" }, "#GGGGGG"), /hex colour/);

  assert.equal(settingProblem({ type: "number", min: 1, max: 10 }, 5), null);
  assert.match(settingProblem({ type: "number", min: 1 }, 0), /at least 1/);
  assert.match(settingProblem({ type: "number", max: 10 }, 11), /at most 10/);
  assert.match(settingProblem({ type: "number" }, "5"), /must be a number/);

  assert.equal(settingProblem({ type: "boolean" }, false), null);
  assert.match(settingProblem({ type: "boolean" }, "false"), /true or false/);

  assert.equal(settingProblem({ type: "url" }, "/docs/"), null);
  assert.equal(settingProblem({ type: "url" }, "https://example.com/x"), null);
  assert.match(settingProblem({ type: "url" }, "//evil.example"), /site-absolute/);

  assert.equal(settingProblem({ type: "text", maxLength: 3 }, "abc"), null);
  assert.match(settingProblem({ type: "text", maxLength: 3 }, "abcd"), /at most 3/);
});

test("a manifest with an unknown setting type is refused", () => {
  const base = { id: "demo", name: "Demo", version: "1.0.0" };
  assert.doesNotThrow(() => validateThemeManifest(base, "demo"));
  assert.throws(
    () =>
      validateThemeManifest(
        { ...base, settings: { accent: { type: "colour", default: "#fff" } } },
        "demo",
      ),
    /not one of text, color, number, boolean, url/,
  );
  assert.throws(
    () =>
      validateThemeManifest(
        { ...base, settings: { accent: { type: "color", default: "not-a-colour" } } },
        "demo",
      ),
    /default must be a hex colour/,
  );
  assert.throws(
    () => validateThemeManifest({ ...base, settings: { "2bad": { type: "text" } } }, "demo"),
    /must start with a letter/,
  );
});

test("a theme built for a future engine is rejected with a clear message", async (t) => {
  const dir = await copySite(t);
  const manifestPath = path.join(dir, "themes", "signal", "theme.json");
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  manifest.engine = "^9.0.0";
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

  const result = build(dir);
  assert.notEqual(result.status, 0, "the build must fail");
  const output = `${result.stdout}${result.stderr}`;
  assert.match(output, /requires engine \^9\.0\.0/);
  assert.match(output, /Upgrade Kinex/);
});

test("an invalid site.json setting names the key and the expected type", async (t) => {
  const dir = await copySite(t);
  const sitePath = path.join(dir, "site.json");
  const config = JSON.parse(await fs.readFile(sitePath, "utf8"));
  config.settings.accent = "bright red";
  await fs.writeFile(sitePath, JSON.stringify(config, null, 2));

  const result = build(dir);
  assert.notEqual(result.status, 0);
  const output = `${result.stdout}${result.stderr}`;
  assert.match(output, /settings\.accent must be a hex colour/);
});

test("changing site.json between builds changes the rendered page", async (t) => {
  const dir = await copySite(t);

  const first = build(dir);
  assert.equal(first.status, 0, first.stderr);
  const before = await fs.readFile(path.join(dir, "dist", "index.html"), "utf8");
  assert.match(before, /Static sites that show their work\./);

  const sitePath = path.join(dir, "site.json");
  const config = JSON.parse(await fs.readFile(sitePath, "utf8"));
  config.settings.tagline = "Settings reach the next build.";
  await fs.writeFile(sitePath, JSON.stringify(config, null, 2));

  const second = build(dir);
  assert.equal(second.status, 0, second.stderr);
  const after = await fs.readFile(path.join(dir, "dist", "index.html"), "utf8");
  assert.match(after, /Settings reach the next build\./);
  assert.equal(
    after.includes("Static sites that show their work."),
    false,
    "the old tagline must be gone",
  );
});
