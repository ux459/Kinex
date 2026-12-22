#!/usr/bin/env node
/**
 * Builds the explanation-layer killer demo.
 *
 * Every artifact is produced by the real `kinex-motion` CLI (bin/kinex-motion.js);
 * this script never writes artifact content itself. It only:
 *   1. runs `export` for the three demos and for the repaired AI spec,
 *   2. runs `validate` for the invalid and the repaired AI specs and records the verdict,
 *   3. writes the two machine-readable reports and the offline gallery `index.html`.
 *
 * Output is deterministic: no timestamps, no absolute paths, fixed JSON key order,
 * and LF line endings. Running the script twice must produce byte-identical files.
 *
 * Usage: node examples/explanation-layer/build.mjs
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** This file lives at <repo>/examples/explanation-layer/build.mjs. */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const CLI = path.join(ROOT, "bin", "kinex-motion.js");

/** Repo-relative prefix, so reports never contain an absolute path. */
const EXAMPLE = "examples/explanation-layer";

/**
 * MIME types are part of the export contract (`docs/MOTION-LAYER.md` §5.1–§5.3);
 * the CLI writes bytes to disk, so the type is recorded from the contract here.
 */
const MIME = {
  html: "text/html",
  svg: "image/svg+xml",
  embed: "text/html",
};

const DEMOS = [
  {
    name: "retry-storm",
    spec: "specs/retry-storm.json",
    primitive: "cause",
    positioning:
      "Attribution: the retry policy, not the slow query, turned one slow second into thirty seconds of outage.",
  },
  {
    name: "cached-read",
    spec: "specs/cached-read.json",
    primitive: "flow",
    positioning:
      "Path: the cache miss does not cost a lookup, it costs a detour through two extra hops.",
  },
  {
    name: "signups-week-32",
    spec: "specs/signups-week-32.json",
    primitive: "aggregate",
    positioning:
      "Composition: no single input is a majority, so fixing the loudest recovers less than half.",
  },
];

const AI_INVALID = "ai/checkout-p99-invalid.json";
const AI_REPAIRED = "ai/checkout-p99.json";
const AI_REQUEST = "ai/request.txt";
const AI_INVALID_REPORT = "ai/checkout-p99-invalid.report.json";
const AI_REPAIR_REPORT = "ai-repair-report.json";

/** Expected verdict for the seeded defect; the build fails if the validator drifts. */
const EXPECTED_INVALID_ERRORS = [
  { code: "E_DURATION_RANGE", path: "/figures/0/duration" },
  { code: "E_DANGLING_REF", path: "/figures/0/inputs/2" },
];

function fail(message) {
  throw new Error(message);
}

/** Run the real CLI from the repo root and fail loudly on an unexpected exit. */
function cli(args, { expect = 0 } = {}) {
  const label = `kinex-motion ${args.join(" ")}`;
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) fail(`${label} could not start: ${result.error.message}`);
  if (result.status === null) {
    fail(`${label} was terminated by signal ${result.signal}.`);
  }
  if (result.status !== expect) {
    fail(
      `${label} exited ${result.status}, expected ${expect}.\n` +
        `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
  }
  return result;
}

function repoPath(relative) {
  return path.join(ROOT, EXAMPLE, relative);
}

function readJson(relative) {
  const text = fs.readFileSync(repoPath(relative), "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`${relative} is not valid JSON: ${error.message}`);
  }
}

function writeText(relative, text) {
  const target = repoPath(relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  return target;
}

function writeJson(relative, value) {
  return writeText(relative, `${JSON.stringify(value, null, 2)}\n`);
}

function fileBytes(relative) {
  return fs.statSync(repoPath(relative)).size;
}

/** Export one document in one format through the CLI, then measure what it wrote. */
function exportArtifact(spec, format, outRelative) {
  const out = `${EXAMPLE}/${outRelative}`;
  cli(["export", `${EXAMPLE}/${spec}`, "--format", format, "--out", out]);
  const bytes = fileBytes(outRelative);
  if (bytes === 0) fail(`${outRelative} is empty after export.`);
  console.log(`  export  ${outRelative} (${format}, ${bytes} bytes)`);
  return { format, file: `${EXAMPLE}/${outRelative}`, ok: true, mime: MIME[format], bytes };
}

function validate(spec, expect) {
  const result = cli(["validate", `${EXAMPLE}/${spec}`], { expect });
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (error) {
    fail(`validate ${spec} did not print JSON: ${error.message}\n${result.stdout}`);
  }
  return { result, parsed };
}

function assertInvalidVerdict(parsed) {
  const actual = (parsed.errors || []).map((entry) => ({
    code: entry.code,
    path: entry.path,
  }));
  const key = (entry) => `${entry.code} ${entry.path}`;
  const actualKeys = actual.map(key).sort();
  const expectedKeys = EXPECTED_INVALID_ERRORS.map(key).sort();
  if (parsed.ok !== false) {
    fail("The seeded-defect spec validated; the demo needs it to be rejected.");
  }
  if (actualKeys.length !== expectedKeys.length || actualKeys.some((k, i) => k !== expectedKeys[i])) {
    fail(
      `Seeded-defect spec produced unexpected errors.\n` +
        `expected: ${expectedKeys.join(", ")}\nactual:   ${actualKeys.join(", ")}`,
    );
  }
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape every spec-derived string that reaches the gallery. */
function esc(value) {
  return String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

function link(relative, label) {
  return `<a href="${esc(relative)}">${esc(label)}</a>`;
}

function renderGallery(demos) {
  const cards = demos
    .map((demo) => {
      const artifacts = demo.artifacts
        .map((artifact) => `<li>${link(artifact.href, artifact.label)}</li>`)
        .join("\n            ");
      return `      <article class="demo">
        <p class="eyebrow">${esc(demo.primitive)}</p>
        <h2>${esc(demo.title)}</h2>
        <p class="positioning">${esc(demo.positioning)}</p>
        <blockquote class="takeaway">${esc(demo.caption)}</blockquote>
        <ul class="links">
            ${artifacts}
        </ul>
        <p class="source">${link(demo.spec, "Source spec")}</p>
      </article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kinex explanation motion layer — demo gallery</title>
<meta name="description" content="Three validated explanation claims (cause, flow, aggregate) plus an AI generate, validate, repair, and export story, all compiled to offline artifacts.">
<style>
:root {
  color-scheme: light dark;
  --paper: #fbfaf7;
  --paper-2: #f3f1ea;
  --card: #ffffff;
  --ink: #171614;
  --muted: #6c6a64;
  --line: #dad6cc;
  --accent: #ff3b1f;
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #14130f;
    --paper-2: #1d1b16;
    --card: #201e19;
    --ink: #f4f1e8;
    --muted: #a9a49a;
    --line: #35322a;
    --accent: #ff6a4d;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 0 1.25rem 4rem;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-sans);
  line-height: 1.55;
}
main, header, footer { max-width: 46rem; margin: 0 auto; }
header { padding: 3rem 0 1rem; }
.eyebrow {
  margin: 0 0 0.4rem;
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
h1 { margin: 0 0 0.75rem; font-size: 2rem; line-height: 1.15; letter-spacing: -0.02em; }
h2 { margin: 0 0 0.5rem; font-size: 1.3rem; line-height: 1.2; }
.lede { margin: 0; color: var(--muted); font-size: 1.05rem; }
.demo {
  margin: 1.5rem 0;
  padding: 1.25rem 1.35rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
.positioning { margin: 0 0 0.75rem; }
.takeaway {
  margin: 0 0 0.9rem;
  padding: 0.6rem 0 0.6rem 0.9rem;
  border-left: 3px solid var(--accent);
  color: var(--ink);
  font-size: 0.98rem;
}
.links { margin: 0; padding-left: 1.1rem; font-family: var(--font-mono); font-size: 0.86rem; }
.links li { margin: 0.15rem 0; }
.source { margin: 0.7rem 0 0; font-family: var(--font-mono); font-size: 0.82rem; color: var(--muted); }
a { color: var(--accent); text-underline-offset: 2px; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
section { margin: 2.5rem 0 0; }
section > p { margin: 0 0 0.75rem; }
ul.plain { padding-left: 1.1rem; }
footer {
  margin-top: 3rem;
  padding-top: 1rem;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 0.8rem;
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
</style>
</head>
<body>
<header>
  <p class="eyebrow">Kinex explanation motion layer</p>
  <h1>Validated explanation motion, compiled offline</h1>
  <p class="lede">Each demo is a claim, not a picture. A small JSON document is validated, then compiled into static artifacts that stay readable without JavaScript, without a network, and without a build server.</p>
</header>
<main>
${cards}
  <section id="ai-story">
    <p class="eyebrow">AI story</p>
    <h2>Generate, validate, repair, export</h2>
    <p>${link(AI_REQUEST, "The request")} asks for an aggregate explanation of a p99 regression. The first spec is structurally valid but semantically wrong: it lists a node it never declares (<code>gc</code>) and asks for a 12000&nbsp;ms duration. The validator rejects it without a browser and returns two stable codes; the repaired spec validates and exports the same three formats.</p>
    <ul class="plain">
      <li>${link(AI_INVALID, "Rejected spec")} and its ${link(AI_INVALID_REPORT, "raw validation report")}</li>
      <li>${link(AI_REPAIRED, "Repaired spec")}</li>
      <li>${link("ai/checkout-p99.html", "Standalone HTML")} · ${link("ai/checkout-p99.svg", "JS-free SVG")} · ${link("ai/checkout-p99.embed.html", "Embed snippet")}</li>
      <li>${link(AI_REPAIR_REPORT, "Repair report")} — real error codes, verdicts, and artifact sizes</li>
    </ul>
  </section>
  <section id="sources">
    <p class="eyebrow">Sources</p>
    <h2>What the build reads</h2>
    <p>Everything above is regenerated from these files by the real CLI:</p>
    <ul class="plain">
      <li>${link("specs/retry-storm.json", "specs/retry-storm.json")} · ${link("specs/cached-read.json", "specs/cached-read.json")} · ${link("specs/signups-week-32.json", "specs/signups-week-32.json")}</li>
      <li>${link(AI_INVALID, AI_INVALID)} · ${link(AI_REPAIRED, AI_REPAIRED)} · ${link(AI_REQUEST, AI_REQUEST)}</li>
      <li>${link("README.md", "README.md")} — regeneration commands, file map, and offline use</li>
    </ul>
  </section>
</main>
<footer>Regenerate with <code>node examples/explanation-layer/build.mjs</code>. No scripts, no external fonts or images, no network requests; open this file directly from disk.</footer>
</body>
</html>
`;
}

function main() {
  console.log("kinex-motion demo build");

  // 1. Three demos: one claim per primitive, three formats each.
  const demos = DEMOS.map((demo) => {
    const spec = readJson(demo.spec);
    const figure = spec.figures[0];
    const artifacts = [
      { format: "html", out: `${demo.name}.html`, label: "Standalone HTML" },
      { format: "svg", out: `${demo.name}.svg`, label: "JS-free animated SVG" },
      { format: "embed", out: `${demo.name}.embed.html`, label: "Embed snippet" },
    ].map((artifact) => {
      const result = exportArtifact(demo.spec, artifact.format, artifact.out);
      return { href: artifact.out, label: artifact.label, format: artifact.format, bytes: result.bytes };
    });
    return {
      ...demo,
      title: spec.title,
      caption: figure.caption,
      artifacts,
    };
  });

  // 2. AI story: reject, capture, repair, validate, export.
  const invalid = validate(AI_INVALID, 1);
  assertInvalidVerdict(invalid.parsed);
  writeText(AI_INVALID_REPORT, invalid.result.stdout);
  console.log(
    `  reject  ${AI_INVALID} (${invalid.parsed.errors.map((entry) => entry.code).join(", ")}, exit 1)`,
  );

  const repaired = validate(AI_REPAIRED, 0);
  if (repaired.parsed.ok !== true || (repaired.parsed.errors || []).length !== 0) {
    fail("The repaired AI spec did not validate cleanly.");
  }
  console.log(`  accept  ${AI_REPAIRED} (ok, exit 0)`);

  // Canonical `data-kx` HTML, counted from the CLI's own stdout (minus the
  // newline the CLI appends when writing to a stream).
  const compiled = cli(["compile", `${EXAMPLE}/${AI_REPAIRED}`]);
  const canonicalHtml = compiled.stdout.endsWith("\n")
    ? compiled.stdout.slice(0, -1)
    : compiled.stdout;
  const canonicalBytes = Buffer.byteLength(canonicalHtml, "utf8");
  if (canonicalBytes === 0) fail("compile produced no canonical HTML.");
  console.log(`  compile ${AI_REPAIRED} (canonical HTML, ${canonicalBytes} bytes)`);

  const aiExports = [
    { format: "html", out: "ai/checkout-p99.html" },
    { format: "svg", out: "ai/checkout-p99.svg" },
    { format: "embed", out: "ai/checkout-p99.embed.html" },
  ].map((artifact) => exportArtifact(AI_REPAIRED, artifact.format, artifact.out));

  // 3. Reports and gallery.
  writeJson(AI_REPAIR_REPORT, {
    schemaVersion: 1,
    kind: "kinex-motion-ai-repair-report",
    request: `${EXAMPLE}/${AI_REQUEST}`,
    invalid: {
      file: `${EXAMPLE}/${AI_INVALID}`,
      validate: {
        ok: invalid.parsed.ok,
        errors: invalid.parsed.errors,
      },
    },
    repaired: {
      file: `${EXAMPLE}/${AI_REPAIRED}`,
      validate: {
        ok: repaired.parsed.ok,
        errors: repaired.parsed.errors,
      },
      compile: {
        output: "canonical-html",
        bytes: canonicalBytes,
      },
      exports: aiExports,
    },
  });
  console.log(`  report  ${AI_REPAIR_REPORT}`);

  writeText("index.html", renderGallery(demos));
  console.log("  gallery index.html");

  const artifactCount =
    demos.reduce((total, demo) => total + demo.artifacts.length, 0) + aiExports.length;
  console.log(
    `built ${artifactCount} artifacts, 2 reports, and 1 gallery in ${EXAMPLE}`,
  );
}

main();
