# Kinex Explanation Motion Layer (M1 Spec and Architecture)

Status: **M1 contract** · `schemaVersion: 1` · Standalone (no `site.json`, no plugin kernel)

This document is the single implementation contract for the M1 explanation layer.
It builds on Kinex's existing `data-kx` primitives (`cause`, `flow`, `aggregate`) and
the research memo in `docs/research/explanation-layer.md`. The goal is **validated
explanatory motion**, not a generic animation toolkit: an AI or human writes a small
JSON claim, a browser-free validator accepts or rejects it with stable codes, and
deterministic exporters emit readable, offline artifacts.

## 1. Scope and positioning

- **In scope**: three-primitive document model; strict semantic validation; fenced
  ```kx Markdown blocks; canonical `data-kx` HTML; standalone HTML, JavaScript-free
  animated SVG, and embeddable HTML snippet exports; AI JSON Schema, prompt, golden
  fixtures, scripted evaluation, CLI, and MCP stdio adapter; a killer demo.
- **Out of scope**: npm publishing, video/MP4, arbitrary keyframes/easing, custom
  primitives, browser-based layout or screenshots, new runtime dependencies, changing
  the existing Kinex build pipeline or `explain-motion` plugin behavior.
- **Compatibility**: canonical HTML uses the existing markup/runtime contract
  (`docs/EXPLAIN-MOTION.md`). Existing site tests and the example site remain green.
  Shared files (`package.json`, README, architecture docs) are edited by the Lead only;
  `package.json` gains only the `kinex-motion` bin entry (and optionally an export map
  preserving deep imports).
- **Host boundary**: `src/motion/**` imports no Kinex kernel/site code. Only the
  exporters read the existing browser runtime/CSS files for inlining.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. Document model

All text in the model is plain text. It is escaped on output, never interpreted as
HTML or Markdown. Compilation trims leading/trailing whitespace on text fields;
internal whitespace is preserved. Unknown properties are rejected at every level.

### 2.1 Document

```json
{
  "schemaVersion": 1,
  "title": "The Retry Storm",
  "description": "One slow query became a 30 second outage.",
  "figures": [ { "primitive": "cause", "...": "..." } ]
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `schemaVersion` | no | If present, must be `1` (`E_UNSUPPORTED_VERSION` otherwise). |
| `title` | yes | String, 1–160 characters after trim (`E_REQUIRED` if empty). |
| `description` | no | String, 1–600 characters after trim. |
| `figures` | yes | Array of 1–12 figures (`E_REQUIRED` if missing or empty; `E_LIMIT` if more than 12). |

### 2.2 Figure and node

Every figure has `primitive`, `nodes`, optional `id`, `caption`, and `duration`, plus
the primitive's reference fields. A node is `{ "id": "...", "title": "...", "note": "..." }`.

| Field | Rules |
| --- | --- |
| `id` on figure/node | String matching `^[A-Za-z][A-Za-z0-9_-]{0,63}$` (`E_INVALID_ID`). All figure and node IDs are unique across the whole document (`E_DUPLICATE_ID`, also covers HTML id validity). Figure `id` is optional. |
| `title` (document/node) | Required string; node title 1–120 chars after trim; empty is `E_REQUIRED`. |
| `note` (node) | Optional string; 1–240 chars after trim if present. |
| `caption` (figure) | Optional in the core model for legacy HTML import; recommended and **required by the AI JSON Schema**. If present, string 1–500 chars after trim. |
| `duration` | Optional finite number in `[100, 10000]` ms; default `1100`; out of range/non-finite is `E_DURATION_RANGE`. Exports always write the effective duration. |
| `nodes` | Array, 2–12 nodes (`E_LIMIT` over 12). No duplicate node IDs anywhere in the document. |
| Primitive | `cause`, `flow`, or `aggregate`; anything else is `E_UNKNOWN_PRIMITIVE`. |

**Primitive reference rules**

- `cause`: `from` (id), `to` (id). They must be different (`E_SELF_REF`).
- `flow`: `from`, `to` (different, `E_SELF_REF`), optional `via` array of 1–8 unique IDs.
  A present `via` must be non-empty and must not include `from`/`to` (`E_VIA_INVALID`);
  repeated entries are `E_DUPLICATE_REF`; more than 8 entries is `E_LIMIT`.
- `aggregate`: `inputs` array of 2–8 unique IDs and `target` (id). Fewer than 2 inputs is
  `E_AGGREGATE_ARITY`, more than 8 is `E_LIMIT`; duplicates are `E_DUPLICATE_REF`;
  target in inputs is `E_VIA_INVALID` (invalid reference role).
- Every reference must name a node in the same figure (`E_DANGLING_REF`). Every node
  must be referenced at least once (`E_UNUSED_NODE`); together these make the node set
  exactly the primitive's referenced set, with no hidden extras.
- Cycles cannot be expressed: `cause` and `flow` are single directional paths
  (`from → to`, optionally `from → via... → to`) and `aggregate` is many-to-one.

### 2.3 Validation result and error rules

```js
validateDocument(spec) // -> { ok, errors: [{ code, path, message }] }
```

`ok` is `true` iff `errors` is empty. Paths are JSON Pointer strings relative to the
document (for example `/figures/0/nodes/1/id`). Validation is total: it never throws
for any JSON value. Errors are sorted lexicographically by `path`, then `code`, then
`message`, so output is deterministic regardless of object key order. Codes and paths
are stable API; messages are human-readable guidance.

| Code | Meaning |
| --- | --- |
| `E_NOT_OBJECT` | Root or a nested value expected to be an object is not. |
| `E_UNKNOWN_FIELD` | Property not allowed by the model at this level. |
| `E_REQUIRED` | Required field missing, required text empty after trim, or the `figures` array empty. |
| `E_TYPE` | Wrong JSON type (including non-integer/negative array indices, wrong node entry type). |
| `E_LIMIT` | Array count or string length exceeds a documented upper cap. |
| `E_UNKNOWN_PRIMITIVE` | `primitive` is not `cause`, `flow`, or `aggregate`. |
| `E_UNSUPPORTED_VERSION` | `schemaVersion` is present and not `1`. |
| `E_INVALID_ID` | Figure/node ID fails the ID pattern. |
| `E_DUPLICATE_ID` | Two figure or node IDs collide document-wide. |
| `E_DURATION_RANGE` | `duration` is not a finite number in `[100, 10000]`. |
| `E_DANGLING_REF` | A reference names no node in the figure. |
| `E_SELF_REF` | `cause`/`flow` `from` and `to` are the same ID. |
| `E_DUPLICATE_REF` | A repeated ID in `via` or `inputs`. |
| `E_VIA_INVALID` | `via` is empty/includes `from` or `to`; or `aggregate.target` is an input. |
| `E_AGGREGATE_ARITY` | Aggregate has fewer than two inputs. |
| `E_UNUSED_NODE` | A declared node is not used by the figure's references. |

Source-level codes (outside model validation): `E_INVALID_JSON`, `E_NO_KX_BLOCK`,
`E_INVALID_HTML`, `E_NESTED_FIGURE`, `E_UNSUPPORTED_FORMAT`. Markdown fence errors
use `/fences/<index>/...` paths, HTML import errors use `/figures/<index>/...`.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. Markdown ```kx blocks

- A fenced block is recognized when its opening line matches `` /^```kx\s*$/ `` and the
  closing line is `` ``` ``. Tilde fences are not recognized.
- The block body is **one strict JSON Document** (the same model as §2; one or more
  figures per block are allowed). No JavaScript/YAML/comments/trailing commas. The
  parser reads only ` ```kx ` blocks; all other Markdown is preserved byte-for-byte.
- `compileMarkdown(markdown)` replaces each valid block (including its fence lines)
  with the compiled canonical HTML for that Document, surrounded by blank lines.
- Atomicity: if any block is invalid JSON or fails validation, `ok` is `false`,
  `html` is the original input unchanged, and all block errors are returned together
  (never silently drop or partially rewrite a figure).
- No ` ```kx ` block → `ok: false`, code `E_NO_KX_BLOCK` at `/`. Non-string input is
  `E_TYPE` at `/`. Markdown limits: 1 MB input; a block document follows §2 limits.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. Canonical HTML and runtime compatibility

`compile(document)` returns `{ ok, html, errors }`. `html` is the canonical fragment
(one `<figure>` per document figure, joined by `\n`). On errors `ok` is false and
`html` is empty. IDs are validated so no escaping is needed there; every text node and
attribute value is HTML-escaped (`& < > " '`).

**Cause** (`from` = source, `to` = target):

```html
<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="a"><span class="kx-node-title">…</span><span class="kx-node-note">…</span></div>
    <span class="kx-node-arrow" aria-hidden="true">→</span>
    <div class="kx-node kx-node--target" id="b">…</div>
  </div>
  <figcaption class="kx-caption">…</figcaption>
</figure>
```

**Flow**: same shell; stage children are `from` (`--source`), arrow, each `via`
(`kx-node--via`), arrow, `to` (`--target`). `data-kx-via` is comma-separated.
**Aggregate**: stage has `kx-motion-stage kx-motion-stage--aggregate`; an inner
`<div class="kx-inputs">` holds input nodes with `kx-node kx-node--input` in `inputs`
order, then an `aria-hidden` arrow, then target node `kx-node--target`; attributes
`data-kx-inputs` (comma-separated) and `data-kx-target`.

Additional rules:

- `id="<figure.id>"` is emitted only when the figure declares `id`. Document-wide ID
  uniqueness guarantees no collisions with node IDs.
- Omit the note `<span>` when no `note`; omit `<figcaption>` when no `caption`; in
  that case the figure gets an `aria-label` such as `"Cause explanation: a → b"` built
  from the primitive and node titles.
- `data-kx-duration` is always the effective duration. `data-kx-state` and `data-kx-runs`
  are left to the existing runtime.
- References resolve by `id` within the top-level figure; no `[data-kx]` nesting is
  emitted. Existing `/assets/kinex.js` + `/assets/explain-motion.css` must accept the
  fragment unchanged (covered by a happy-dom runtime test).

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. Exports (offline, deterministic)

`exportMotion(document, { format })` returns `{ ok, output, mime, errors }` for
`format` in `html | svg | embed`; an unsupported format returns
`E_UNSUPPORTED_FORMAT` at `/format`. All exports validate first and return `output: ""`
on errors. Same input + format + runtime files → byte-identical output. No export
writes files; the CLI handles `--out`.

### 5.1 `html` — standalone offline page

- Complete `<!doctype html>` document (`lang="en"`), UTF-8/viewport meta, escaped
  `<title>` and optional `<meta name="description">`, visible document title/description.
- Inline `<style>`: scoped design-token fallbacks (`:root` + dark scheme), the full
  existing `src/runtime/explain-motion.css`, and small page styles. Inline `<script>`:
  the full existing `src/runtime/kinex.js`.
- No external URLs, fonts, images, imports, or network requests. Without JS all nodes
  and captions remain readable; with JS the existing runtime plays/replays figures.
- The runtime script is embedded verbatim; CSS is embedded verbatim plus fallback
  tokens/page layout. Determinism depends on those checked-in files.

### 5.2 `svg` — standalone JavaScript-free animated SVG

- `<?xml version="1.0" encoding="UTF-8"?>` + `<svg xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 W H" width="W" height="H" role="img" aria-labelledby="kx-title kx-desc">`.
  The only permitted `http://` occurrence is this SVG namespace identifier.
- `<title id="kx-title">` = document title, `<desc id="kx-desc">` = description or
  joined captions. Document title/description are also visibly rendered at the top.
- Deterministic layout computed from the model (not DOM): fixed base width (760 px),
  flows widen to fit up to 10 horizontal nodes (node width 168, gap 40); cause uses two
  wide cards; aggregate stacks inputs left and target right; each figure includes its
  wrapped caption. Vertical positions derive only from wrapped line counts, so layout
  is stable across runs.
- Draws node rounded rectangles + wrapped `<text>` titles/notes, edge paths with
  `pathLength="1"` and class `kx-edge`, moving packets as `<circle class="kx-packet">`
  with declarative SMIL `<animateMotion>` (no `<script>`), and visible arrow/dot markers
  at targets. Inline `<style>` handles dash drawing (`@keyframes kx-draw`) and includes
  `@media (prefers-reduced-motion: reduce)` that disables animation and shows the final
  frame (solid edges, no packets).
- Every text/attribute is XML-escaped; no raw HTML, no `<script>`, no event attributes,
  no external references or fonts. HTML and SVG share one validated semantic model and
  are tested for semantic parity (same node IDs/titles/captions and reference edges);
  their geometry engines differ by target (DOM/CSS vs deterministic SVG layout) and the
  contract does not promise pixel-identical output between interactive HTML and SVG.

### 5.3 `embed` — self-contained embeddable snippet

- An HTML fragment, not a full document: a root `<div class="kinex-motion-embed"
  data-kinex-motion-embed>` containing an inline scoped `<style>` (tokens scoped to
  the root, full runtime CSS, embed layout), an `<article>` with escaped title,
  optional description and canonical figures, and an inline `<script>` with the
  runtime source. All figures in the document are included.
- Pasteable into an existing HTML page; runs the existing runtime over the inserted
  figures, has no external resources, and does not set global body/html styles or
  override page tokens outside the root. Multiple snippets are safe (runtime uses a
  WeakSet guard); no JS still reads as document content.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. AI / Agent interface

- **JSON Schema 2020-12**: `src/motion/ai/schema/motion-spec.schema.json` describes the
  §2 model strictly (`additionalProperties: false`, `oneOf` cause/flow/aggregate),
  including required `caption` (1–500), title/node/text limits, ID pattern, duration
  bounds, unique/document-wide rules left to semantic validation. `schemaVersion` is
  allowed with `const: 1`.
- **Prompt**: `src/motion/ai/prompts.js` exports `SYSTEM_PROMPT`, `TOOL_DESCRIPTION`,
  `buildUserPrompt(explanation)`, and `buildRepairPrompt(previousJson, errors)`.
  Instructions: output one JSON object only (never HTML); use only the three
  primitives; make the caption state the explanatory claim; keep node text short; if
  validation fails, repair only the reported paths and re-emit the whole object.
- **Node API** (`src/motion/ai/adapter.js`): `evaluateFixtures(dir)` runs a fixture
  directory; `createMcpHandler()` returns a pure JSON-RPC handler; `runMcpServer()`
  serves stdio. `validateDocument`/`compile`/`exportMotion` are the real backend.
- **Golden fixtures**: `tests/fixtures/motion-ai/*.json`, ≥8 files (target 16: 8 valid
  + 8 invalid), each envelope `{ "name", "valid", "note", "spec" }` (optional
  `expectedError`). Every fixture is checked with the semantic validator, the JSON
  Schema subset checker, and for valid cases real compile + all three exports. A
  summary is printed and returned with per-case classification, schema result, error
  codes, and output byte lengths.
- **CLI** `bin/kinex-motion.js` (`kinex-motion` bin): `validate [file|-]`,
  `compile [file|-] [--out path] [--type json|markdown|html]`,
  `export [file|-] --format html|svg|embed [--out path]`, `schema`, `prompt`,
  `eval [dir]`, `mcp`, `--help`, `--version`. Without `--type`, compile detects `.md`
  / ```kx fences as Markdown, `<... data-kx` content as HTML import, otherwise JSON.
  Exit codes: 0 success, 1 validation/export/eval failure, 2 usage or I/O error.
  `validate` always prints `{ok, errors}` JSON to stdout (exit 0/1); `eval` prints its
  JSON summary to stdout (exit 0/1); `schema` and `prompt` print their artifact to
  stdout. Compile/export failures print `{ok:false, errors}` JSON to stderr; `mcp`
  stdout is protocol-only and diagnostics go to stderr.
- **MCP stdio**: newline-delimited JSON-RPC 2.0 (also accepts `Content-Length` framed
  messages). Supports `initialize` (protocolVersion `2024-11-05`, server info
  `kinex-motion` with the package version — `0.1.6` in this tree, capabilities.tools), `notifications/initialized` (no reply),
  `ping`, `tools/list`, `tools/call`. Tools: `kinex_motion_validate` `{spec}` →
  `{ok, errors}`; `kinex_motion_compile` `{spec}` → canonical HTML text;
  `kinex_motion_export` `{spec, format}` → artifact text. Validation failures are
  normal tool results with `isError: true` and JSON text, not protocol crashes.
- **Node public API** (`src/motion/index.js`): `validateDocument`, `validateSpec`
  (alias), `compile`, `compileMarkdown`, `importMotionHtml`, `exportMotion`,
  `normalizeDocument` (internal-use normalized copy), constants (`PRIMITIVES`,
  `DEFAULT_DURATION`, `MIN_DURATION`, `MAX_DURATION`, `SCHEMA_VERSION`), plus AI
  `evaluateFixtures`/`createMcpHandler` re-exported. `src/motion/cli.js` exports
  `runCli(argv, io)` for tests.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 7. Module layout and boundaries

```
bin/kinex-motion.js                 CLI entry
src/motion/index.js                 public API + re-exports
src/motion/core/model.js            constants, validation, normalization
src/motion/core/render.js           canonical HTML, escaping
src/motion/core/markdown.js         ```kx extraction/replacement
src/motion/core/html-import.js      existing data-kx HTML -> Document
src/motion/export/html.js           standalone HTML
src/motion/export/svg.js            standalone SVG
src/motion/export/embed.js          embeddable snippet
src/motion/export/index.js          exportMotion dispatcher
src/motion/ai/schema/motion-spec.schema.json
src/motion/ai/schema-check.js       dependency-free subset JSON Schema checker
src/motion/ai/prompts.js
src/motion/ai/adapter.js            fixtures, MCP handler/server
src/motion/cli.js                   CLI implementation
tests/motion-core.test.mjs
tests/motion-export.test.mjs
tests/motion-ai.test.mjs
tests/fixtures/motion-ai/*.json
tests/motion-adversarial.test.mjs
docs/MOTION-LAYER.md (this file), docs/MOTION-AI.md, docs/research/explanation-layer.md
examples/explanation-layer/**       demo sources + generated artifacts
```

Core has no dependency on export/AI. Export depends on core. AI adapter/CLI compose
core + export. Existing Kinex source is untouched except one additive alias selector
(`.kx-node-note` beside `.kx-node-meta`) in `src/runtime/explain-motion.css`, so canonical
HTML notes render like legacy notes; shared docs/package metadata are updated by the Lead.
HTML import reads `.kx-node-title` / `.kx-node-note` (or legacy `.kx-node-meta`), trims
text, collapses runs that contain line breaks, and preserves inline internal whitespace
so canonical HTML round-trips exactly.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 8. Security and accessibility baseline

- **No raw HTML**: spec fields are plain text; all HTML/XML output escapes by
  construction. No `innerHTML` from spec, no `eval`, no dynamic import, no raw URL
  attributes. IDs match a strict pattern and are the only values inserted into `id`
  and `data-kx-*` attributes. Durations are validated finite numbers.
- **No external loading**: all offline artifacts contain no external links, fonts,
  images, scripts, or CSS imports/URLs (SVG namespace URI excepted). Inline runtime/CSS
  come only from checked-in repository files.
- **Hostile input**: `__proto__`/`constructor`/unknown keys are rejected; oversized
  arrays/strings, non-object values, NaN/Infinity, wrong types, or malformed JSON never
  throw and never hang (caps + atomic markdown failure).
- **Accessibility**: captions are the visible claim and are recommended everywhere /
  required by the AI schema; standalone documents have title + description; SVG is
  `role="img"` with `<title>`/`<desc>` and readable text; arrows are `aria-hidden`;
  reduced-motion media queries disable animation for both the interactive runtime and
  the SVG; no-JS readers still get all node text and captions. Playback is triggered automatically on intersection; no replay button is
  inserted.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 9. Killer demo and deliverable set

`examples/explanation-layer/` contains source specs, an AI-repair showcase, and
artifacts generated by the real CLI (not hand-edited):

1. **The Retry Storm** (`cause`): One slow query → 30s outage; caption states the
   retry policy is the cause. Output: standalone HTML + JS-free SVG + embed.
2. **Where a Cached Read Actually Goes** (`flow`): Browser → CDN edge (miss) → App
   server → Database; caption names the detour as the cost. Output: standalone HTML +
   JS-free SVG.
3. **Why Signups Fell 18% in Week 32** (`aggregate`): four inputs (ads paused, 4.1s
   LCP, pricing 404, holiday week) → signups −18%; caption states no single majority.
   Output: standalone HTML + JS-free SVG.
4. **AI generate → validate → repair → export story**: `ai/checkout-p99-invalid.json`
   (dangling `gc` reference + duration 12000) is rejected with codes; the repaired
   `ai/checkout-p99.json` validates and exports the same three formats. Because the
   JSON Schema enforces the duration bound too, the invalid file is schema-invalid and
   semantically invalid; the provider-side schema loop and the local validator agree.
   A small `ai-repair-report.json` records the real error list and final validation.

Generated artifacts live beside sources with clear names (`retry-storm.html`,
`retry-storm.svg`, `retry-storm.embed.html`, and so on) plus `index.html`, a
self-contained gallery linking only local files and generated from the same specs.
The README of the example directory explains regeneration commands. Each artifact
opens offline; each figure's caption gives the 10-second takeaway.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 10. Acceptance and verification matrix

| Area | Checks |
| --- | --- |
| Model/validator | Three primitives valid; every error code above exercised; deterministic sorted errors; never throws on hostile values; limits; IDs; document-wide uniqueness. |
| Canonical HTML | Exact structure per primitive; escaping; classes/attributes; no nested `data-kx`; existing `KinexMotion.inspect/play` accepts it under happy-dom (including reduced motion). |
| Markdown | Multiple fences; content outside preserved; replacement HTML; invalid block atomic failure + `E_NO_KX_BLOCK`; invalid JSON. |
| HTML import | Round-trip canonical -> document -> canonical for all primitives; nested/duplicate/dangling errors. |
| Exports | html/svg/embed no external URLs; SVG has no `<script>` and has `<title>`, `<desc>`, CSS animation, reduced-motion rule, `<animateMotion>`; embed scoped; determinism (same bytes); hostile escaping; no-JS text present; happy-dom runtime smoke for standalone HTML/embed. |
| AI | Schema file parses; valid fixtures accepted by schema subset checker; invalid fixtures split schema/semantic; 16 goldens >=8; evaluator passes; prompt files export strings; MCP handler + spawned stdio tool calls work. |
| CLI | All commands run from an empty temp dir with no `site.json`; exit codes; `--out`; stdin; schema/prompt; eval. |
| Demo | Source specs compile through CLI; generated files match deterministic re-run; index links local only; AI repair report matches real validate outputs. |
| Regression | `npm test` includes existing 39 tests; example blog `kinex check`/`build` unaffected; no new dependencies; no commit. |

Execution notes: shared files are backed up (`/tmp/kinex-m1-backup/`) before editing;
all project files and docs are English; user-facing replies are Chinese; `docs/workflow/`
is Chinese. Any scope or interface change is recorded in the task board/decisions and
re-reviewed. For M1, `caption` remains optional in the core model (legacy import
compatibility) but required in the AI schema and all demo fixtures.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 11. Versioning, extension, and rollback

- `schemaVersion: 1` is the M1 contract. Unknown top-level fields are errors.
- **Adding a primitive** requires all of: model/validator rules, schema, canonical
  renderer, all three exporters, fixtures/tests, and docs — no free-form extensions.
- Rollback: new implementation lives in `src/motion/**`, `bin/kinex-motion.js`,
  `tests/motion-*`, `tests/fixtures/motion-ai/**`, and `examples/explanation-layer/**`;
  remove those and restore `package.json`, `README.md`, `docs/ARCHITECTURE.md`, and
  `docs/EXPLAIN-MOTION.md` from backups to return to the pre-M1 state.
- Future versions may add fields or primitives only under a new `schemaVersion`;
  version 1 validators reject unknown fields rather than guessing.
