# Kinex Motion AI Interface

Status: **implemented** for `schemaVersion: 1`. This document is the guide for making an AI
or Agent produce a **validated, explainable** Kinex motion document. The normative model,
validation rules, and export contract live in
[`MOTION-LAYER.md`](MOTION-LAYER.md); this file covers the AI-facing pieces built on top
of them.

The AI interface has no model SDK and no network access. It is a set of artifacts that any
host can wire to its own model:

| Piece | Location | How to use it |
| --- | --- | --- |
| JSON Schema | `src/motion/ai/schema/motion-spec.schema.json` | Structured output / tool parameter schema; print with `kinex-motion schema` |
| System prompt | `src/motion/ai/prompts.js` (`SYSTEM_PROMPT`) | System/developer instruction; print with `kinex-motion prompt` |
| Prompt builders | `src/motion/ai/prompts.js` (`buildUserPrompt`, `buildRepairPrompt`, `TOOL_DESCRIPTION`) | Build a generation request and a validation-feedback repair request |
| Golden fixtures | `tests/fixtures/motion-ai/*.json` | Regression corpus of 16 cases (8 valid, 8 invalid) |
| Evaluator | `evaluateFixtures(dir)` in `src/motion/ai/adapter.js` | `kinex-motion eval [dir]` or import the function |
| MCP server | `createMcpHandler()`, `runMcpServer()` in `src/motion/ai/adapter.js` | `kinex-motion mcp` over stdio |

## 1. Schema

The schema is JSON Schema draft 2020-12 and is intentionally stricter than the core model
in one place: **every figure requires a `caption`**. The core model still accepts a
caption-less figure for legacy HTML import; the AI schema does not, so generated figures
always state their explanatory claim.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://kinex.dev/schemas/motion-spec-1.0.0.json",
  "type": "object",
  "additionalProperties": false,
  "required": ["title", "figures"]
}
```

Shape, after `MOTION-LAYER.md` §2:

- root: optional `schemaVersion: 1`, `title` (1–160), optional `description` (1–600),
  `figures` (1–12)
- each figure: `primitive` (`cause` | `flow` | `aggregate`), optional figure `id`,
  `nodes` (2–12), required `caption` (1–500), optional `duration` (100–10000 ms)
- node: `id`, `title` (1–120), optional `note` (1–240)
- `cause`: `from`, `to`
- `flow`: `from`, `to`, optional `via` (1–8)
- `aggregate`: `inputs` (2–8), `target`
- every object is closed (`additionalProperties: false`)

**Schema and semantic validation are both required.** The schema checks JSON shape and
per-field bounds only. Document-wide rules are owned by `src/motion/core/model.js` and are
reported with stable error codes and JSON Pointer paths:

- unique figure and node IDs across the document (`E_DUPLICATE_ID`)
- every reference names a node in the same figure (`E_DANGLING_REF`)
- every node is referenced at least once (`E_UNUSED_NODE`)
- `from`/`to` differ (`E_SELF_REF`); valid `via` and aggregate input roles
  (`E_VIA_INVALID`, `E_AGGREGATE_ARITY`, `E_DUPLICATE_REF`)
- ID pattern, duration range, text bounds, and unknown fields

A document is accepted only when both layers pass. The local schema checker in
`src/motion/ai/schema-check.js` is dependency-free and supports only the subset used by
this schema (local `$ref`, `type`, `const`, `enum`, `pattern`, min/max length, min/max,
min/max items, `items`, `required`, `properties`, `additionalProperties: false`, `oneOf`,
`allOf`, `anyOf`). It is not a general-purpose JSON Schema implementation.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. Prompts

`SYSTEM_PROMPT` asks for exactly one JSON object with no prose, Markdown, or code fences;
restricts output to the three primitives; requires a claim-style caption on every figure;
and requires targeting only the reported paths during repair. `TOOL_DESCRIPTION` is a
short description for hosts that expose the validator/compiler as a model tool.

```js
import {
  SYSTEM_PROMPT,
  buildUserPrompt,
  buildRepairPrompt,
} from "./src/motion/ai/prompts.js";

const messages = [
  { role: "system", content: SYSTEM_PROMPT },
  { role: "user", content: buildUserPrompt("Explain why checkout p99 tripled.") },
];

// After the model replies with text:
const repair = buildRepairPrompt(modelText, validation.errors);
```

`buildUserPrompt(explanation)` accepts a string or any JSON-serializable value and returns
the user-message text, ending with "Return only the JSON document". `buildRepairPrompt(previousJson,
errors)` embeds the previous JSON and a bullet list of `path [CODE]: message` lines and
asks for the complete corrected object. Neither builder calls a model, reads the network,
or throws on odd input.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. Golden fixtures and evaluation

Each fixture is an envelope:

```json
{
  "name": "invalid-dangling-ref",
  "valid": false,
  "expectedError": "E_DANGLING_REF",
  "note": "Why this case exists.",
  "spec": { "...": "the motion document" }
}
```

- `valid: true` cases must pass semantic validation, pass the JSON Schema check, compile
  to canonical HTML, and export to `html`, `svg`, and `embed`.
- `valid: false` cases must be rejected by at least one layer. `expectedError` (a core
  error code) and `expectedSchemaError: true` (schema-only failure) are checked when
  present.
- Files are evaluated in sorted filename order. Unreadable, invalid-JSON, or non-object
  fixtures become failed cases with `E_BAD_FIXTURE` instead of throwing.

`evaluateFixtures(dir)` returns:

```json
{
  "ok": true,
  "total": 16,
  "passed": 16,
  "failed": 0,
  "cases": [
    {
      "file": "valid-flow-cached-read.json",
      "name": "valid-flow-cached-read",
      "valid": true,
      "passed": true,
      "semanticOk": true,
      "schemaOk": true,
      "errors": [],
      "schemaErrors": [],
      "compileOk": true,
      "exports": { "html": true, "svg": true, "embed": true },
      "sizes": { "html": 41000, "svg": 5200, "embed": 40800 }
    }
  ]
}
```

Use it from the CLI:

```sh
kinex-motion eval                       # tests/fixtures/motion-ai
kinex-motion eval path/to/fixtures      # any directory of envelopes
```

Exit code `0` means `ok: true`; `1` means at least one case failed or the directory/schema
could not be read. `--help` prints usage.

The current corpus (16 files) covers the three valid primitives, optional fields, multi-
figure documents, min/max durations, and the schema-only cases, plus invalid cases for
single-input aggregate, dangling reference, duplicate node ID, duration range, missing
caption, unknown field, self reference, and unused node. The suite in
`tests/motion-ai.test.mjs` locks the evaluator and the repair story.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. MCP server

`kinex-motion mcp` serves the validator, compiler, and exporters as a **JSON-RPC 2.0**
MCP server over stdio. It speaks both newline-delimited JSON and `Content-Length` framed
JSON on input; responses use the framing of the request. Notifications (messages without
`id`) never receive a response. Logs go to stderr only; stdout is protocol output.

Client configuration for an MCP host that launches stdio servers:

```json
{
  "mcpServers": {
    "kinex-motion": {
      "command": "node",
      "args": ["/path/to/Kinex/bin/kinex-motion.js", "mcp"]
    }
  }
}
```

After a global/local install the same entry can be `kinex-motion mcp`.

### Protocol surface

- `initialize` → `protocolVersion: "2024-11-05"`,
  `capabilities: { tools: {} }`,
  `serverInfo: { name: "kinex-motion", version: "<package version>" }` — the
  adapter reports the version of the package it ships in (`0.1.6` in this
  tree); it is a literal in the adapter and is bumped with the release
- `ping` → `{}`
- `tools/list` → the three tools below
- `tools/call` → `{ content: [{ type: "text", text }], isError }`
- unknown method → JSON-RPC `-32601`; unknown tool → `-32602`; invalid request → `-32600`;
  malformed JSON → `-32700`; internal failure → `-32603`

### Tools

| Tool | Arguments | Success result | Failure result |
| --- | --- | --- | --- |
| `kinex_motion_validate` | `{ spec }` | JSON text `{ ok: true, errors: [] }`, `isError: false` | JSON text `{ ok: false, errors: [...] }`, `isError: true` |
| `kinex_motion_compile` | `{ spec }` | canonical `data-kx` HTML fragment, `isError: false` | JSON text `{ ok: false, errors: [...] }`, `isError: true` |
| `kinex_motion_export` | `{ spec, format: "html" \| "svg" \| "embed" }` | the exported artifact, `isError: false` | JSON text `{ ok: false, errors: [...] }`, `isError: true` |

All tool `spec` arguments use the motion document schema above. Semantic validation
failures are normal tool results with `isError: true`, not JSON-RPC errors. The stdio
reader limits a frame to 4 MiB; oversized frames are logged to stderr and skipped so a
host cannot grow memory without bound.

### Programmatic handler

```js
import { createMcpHandler } from "./src/motion/ai/adapter.js";

const handler = createMcpHandler();
const response = handler.handle({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: {
    name: "kinex_motion_export",
    arguments: { spec: motionDoc, format: "svg" },
  },
});
```

`createMcpHandler()` is pure and synchronous; it never writes to stdio. `runMcpServer({
input, output, error })` wraps it with the stdio transport.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. Generate → validate → repair → export

The M1 story is a closed loop, not a single prompt:

1. Send `SYSTEM_PROMPT` plus `buildUserPrompt(request)` to the model.
2. Parse the reply as JSON and call `validateDocument` (or the validate tool).
3. On errors, send `buildRepairPrompt(modelText, errors)` back to the model. Repair must
   target the reported paths and re-emit the whole object.
4. Validate again; on success compile to canonical HTML and export to HTML, SVG, and
   embed.

The worked example lives in `examples/explanation-layer/`:

- `ai/request.txt` — the explanation request
- `ai/checkout-p99-invalid.json` — model output with `E_DURATION_RANGE` and
  `E_DANGLING_REF`
- `ai/checkout-p99.json` — repaired document
- `ai/checkout-p99.{html,svg,embed.html}` — exported artifacts
- `ai-repair-report.json` — recorded validate/compile/export verdicts
- `build.mjs` — regenerates all artifacts through the real CLI:

```sh
node examples/explanation-layer/build.mjs
```

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. Guarantees and limits

- **Offline and deterministic**: schema, prompts, fixtures, evaluator, and MCP server use
  only Node built-ins and existing package dependencies. Artifacts embed their runtime and
  stylesheet; no external fonts, scripts, or network requests are added.
- **Strict by design**: unknown fields are rejected; all text is treated as plain text and
  escaped on output; document-wide ID and reference integrity is enforced in addition to
  the JSON Schema.
- **Static artifacts only**: HTML, JavaScript-free animated SVG, and an embeddable HTML
  snippet. There is no video/MP4 output, no arbitrary keyframes/easing, and no custom
  primitive in `schemaVersion: 1`.
- **Versioning**: adding a primitive or changing the contract requires a new
  `schemaVersion`; the schema and core validator reject unknown fields rather than
  guessing. Any change to the schema must be mirrored in `MOTION-LAYER.md`, the fixtures,
  and `tests/motion-ai.test.mjs`.
- **No model invocation**: Kinex does not call an LLM, store keys, or manage conversations.
  The host model is responsible for generation; Kinex only validates, repairs via prompt
  construction supplied by the host, compiles, and exports.
