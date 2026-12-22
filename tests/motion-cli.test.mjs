/* Kinex explanation motion CLI tests. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { compileMarkdown } from "../src/motion/core/markdown.js";
import { importMotionHtml } from "../src/motion/core/html-import.js";
import { renderDocumentHtml } from "../src/motion/core/render.js";
import { normalizeDocument } from "../src/motion/core/model.js";
import { exportMotion } from "../src/motion/export/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "kinex-motion.js");
const DEMO = path.join(ROOT, "examples", "explanation-layer");
const VALID_SPEC = path.join(DEMO, "specs", "retry-storm.json");
const INVALID_AI_SPEC = path.join(DEMO, "ai", "checkout-p99-invalid.json");
const REPAIRED_AI_SPEC = path.join(DEMO, "ai", "checkout-p99.json");

function run(args, { input, cwd, timeout = 20000 } = {}) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd: cwd || ROOT,
    input,
    encoding: "utf8",
    timeout,
  });
  return {
    status: result.status,
    signal: result.signal,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
  };
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kinex-motion-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("--version and --help are discoverable", () => {
  const version = run(["--version"]);
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), "0.1.6");

  const help = run(["--help"]);
  assert.equal(help.status, 0);
  for (const fragment of ["validate", "compile", "export", "eval", "schema", "prompt", "mcp"]) {
    assert.match(help.stdout, new RegExp(fragment));
  }
});

test("unknown command and missing options exit 2 with usage text", () => {
  const unknown = run(["nope"]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown command/);

  const exportMissing = run(["export", VALID_SPEC]);
  assert.equal(exportMissing.status, 2);
  assert.match(exportMissing.stderr, /--format/);

  const compileBadType = run(["compile", VALID_SPEC, "--type", "pdf"]);
  assert.equal(compileBadType.status, 2);
  assert.match(compileBadType.stderr, /--type/);

  const schemaExtra = run(["schema", "extra"]);
  assert.equal(schemaExtra.status, 2);
  assert.match(schemaExtra.stderr, /no arguments/);
});

test("validate accepts a valid file and rejects the invalid AI spec", () => {
  const valid = run(["validate", VALID_SPEC]);
  assert.equal(valid.status, 0);
  const validJson = JSON.parse(valid.stdout);
  assert.equal(validJson.ok, true);
  assert.deepEqual(validJson.errors, []);

  const invalid = run(["validate", INVALID_AI_SPEC]);
  assert.equal(invalid.status, 1);
  const invalidJson = JSON.parse(invalid.stdout);
  assert.equal(invalidJson.ok, false);
  const codes = invalidJson.errors.map((error) => error.code);
  assert.ok(codes.includes("E_DANGLING_REF"));
  assert.ok(codes.includes("E_DURATION_RANGE"));
});

test("validate reads stdin with '-' and reports malformed JSON structurally", () => {
  const spec = fs.readFileSync(VALID_SPEC, "utf8");
  const valid = run(["validate", "-"], { input: spec });
  assert.equal(valid.status, 0);
  assert.equal(JSON.parse(valid.stdout).ok, true);

  const malformed = run(["validate", "-"], { input: "{not json" });
  assert.equal(malformed.status, 1);
  const report = JSON.parse(malformed.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.errors[0].code, "E_INVALID_JSON");
});

test("compile auto-detects JSON and emits canonical HTML", () => {
  const result = run(["compile", VALID_SPEC]);
  assert.equal(result.status, 0, result.stderr);
  const spec = JSON.parse(fs.readFileSync(VALID_SPEC, "utf8"));
  const expected = renderDocumentHtml(normalizeDocument(spec));
  assert.equal(result.stdout.trimEnd(), expected);
  assert.match(result.stdout, /<figure[^>]*data-kx="cause"/);
  assert.match(result.stdout, /data-kx-duration="1200"/);
});

test("compile reads Markdown from stdin and HTML from a file", (t) => {
  const dir = tempDir(t);
  const spec = JSON.parse(fs.readFileSync(VALID_SPEC, "utf8"));
  const markdown = `# Motion\n\n\`\`\`kx\n${JSON.stringify(spec, null, 2)}\n\`\`\`\n\nAfter.\n`;
  const mdResult = run(["compile", "-"], { input: markdown });
  assert.equal(mdResult.status, 0, mdResult.stderr);
  assert.doesNotMatch(mdResult.stdout, /```kx/);
  assert.match(mdResult.stdout, /^# Motion/);
  assert.match(mdResult.stdout, /After\./);
  assert.match(mdResult.stdout, /<figure[^>]*data-kx="cause"/);

  const html = `${exportMotion(spec, { format: "html" }).output}`;
  const htmlPath = path.join(dir, "standalone.html");
  fs.writeFileSync(htmlPath, html);
  const htmlResult = run(["compile", htmlPath]);
  assert.equal(htmlResult.status, 0, htmlResult.stderr);
  assert.match(htmlResult.stdout, /^<figure[^>]*data-kx="cause"/);
  assert.doesNotMatch(htmlResult.stdout, /<html/i);

  const mdPath = path.join(dir, "doc.md");
  fs.writeFileSync(mdPath, markdown);
  const outPath = path.join(dir, "nested", "out.html");
  const outResult = run(["compile", mdPath, "--out", outPath]);
  assert.equal(outResult.status, 0, outResult.stderr);
  assert.equal(outResult.stdout, "");
  const written = fs.readFileSync(outPath, "utf8");
  assert.equal(written.trimEnd(), compileMarkdown(markdown).html.trimEnd());
});

test("compile reports validation errors on stderr and exits 1", () => {
  const invalid = run(["compile", INVALID_AI_SPEC]);
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, "");
  const report = JSON.parse(invalid.stderr);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => error.code === "E_DANGLING_REF"));

  const badJson = run(["compile", "-"], { input: "{" });
  assert.equal(badJson.status, 1);
  assert.equal(JSON.parse(badJson.stderr).errors[0].code, "E_INVALID_JSON");
});

test("export writes html, svg and embed to stdout and --out files", (t) => {
  const dir = tempDir(t);
  for (const format of ["html", "svg", "embed"]) {
    const result = run(["export", VALID_SPEC, "--format", format]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.length > 200);
    if (format === "svg") assert.match(result.stdout, /^<\?xml version="1\.0"/);
    if (format === "html") assert.match(result.stdout, /^<!doctype html>/i);
    if (format === "embed") {
      assert.match(result.stdout, /^<div class="kinex-motion-embed"/);
      assert.doesNotMatch(result.stdout, /<!doctype|<html/i);
    }

    const out = path.join(dir, `motion.${format}`);
    const saved = run(["export", VALID_SPEC, "--format", format, "--out", out]);
    assert.equal(saved.status, 0, saved.stderr);
    assert.equal(fs.readFileSync(out, "utf8").trimEnd(), result.stdout.trimEnd());
  }
});

test("export rejects unsupported formats and invalid documents with exit 1", () => {
  const unsupported = run(["export", VALID_SPEC, "--format", "pdf"]);
  assert.equal(unsupported.status, 1);
  assert.equal(unsupported.stdout, "");
  const report = JSON.parse(unsupported.stderr);
  assert.equal(report.errors[0].code, "E_UNSUPPORTED_FORMAT");

  const invalid = run(["export", INVALID_AI_SPEC, "--format", "html"]);
  assert.equal(invalid.status, 1);
  const invalidReport = JSON.parse(invalid.stderr);
  assert.ok(invalidReport.errors.some((error) => error.code === "E_DURATION_RANGE"));
});

test("schema and prompt print usable artifacts", () => {
  const schema = run(["schema"]);
  assert.equal(schema.status, 0);
  const parsed = JSON.parse(schema.stdout);
  assert.equal(parsed.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.ok(parsed.$defs?.cause && parsed.$defs?.flow && parsed.$defs?.aggregate);

  const prompt = run(["prompt"]);
  assert.equal(prompt.status, 0);
  assert.match(prompt.stdout, /You are Kinex Motion/);
  assert.match(prompt.stdout, /caption/i);
});

test("eval runs the golden corpus and exits 0 when all cases pass", () => {
  const result = run(["eval"]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.ok(report.total >= 16);
  assert.equal(report.failed, 0);
});

test("repaired AI demonstration spec validates, compiles and exports", () => {
  const validate = run(["validate", REPAIRED_AI_SPEC]);
  assert.equal(validate.status, 0, validate.stdout);
  assert.equal(JSON.parse(validate.stdout).ok, true);

  const compiled = run(["compile", REPAIRED_AI_SPEC]);
  assert.equal(compiled.status, 0, compiled.stderr);
  assert.match(compiled.stdout, /data-kx="aggregate"/);

  for (const format of ["html", "svg", "embed"]) {
    const exported = run(["export", REPAIRED_AI_SPEC, "--format", format]);
    assert.equal(exported.status, 0, exported.stderr);
    assert.ok(exported.stdout.length > 200);
  }
});

test("file I/O failures exit 2 with a diagnostic", () => {
  const missing = run(["validate", "/definitely/missing/spec.json"]);
  assert.equal(missing.status, 2);
  assert.equal(missing.stdout, "");
  assert.match(missing.stderr, /error:/);
});

test("package bin and import helpers stay aligned with CLI artifacts", (t) => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.bin["kinex-motion"], "bin/kinex-motion.js");
  const stat = fs.statSync(BIN);
  assert.ok((stat.mode & 0o111) !== 0, "bin/kinex-motion.js should be executable");

  const dir = tempDir(t);
  const spec = JSON.parse(fs.readFileSync(VALID_SPEC, "utf8"));
  const html = renderDocumentHtml(normalizeDocument(spec));
  const imported = importMotionHtml(html, { title: spec.title, description: spec.description });
  assert.equal(imported.ok, true);
  assert.equal(renderDocumentHtml(normalizeDocument(imported.document)), html);

  const md = "prefix\n\n```kx\n" + JSON.stringify(spec) + "\n```\n\nsuffix\n";
  assert.equal(compileMarkdown(md).ok, true);
  assert.ok(fs.existsSync(dir));
});
