---
title: "Motion an AI can validate"
eyebrow: "AI interface"
summary: "A strict JSON grammar, JSON Schema, generation and repair prompts, exact error paths, golden fixtures, and an MCP surface — built so generated explanations can be checked, not just admired."
---

The hard part of generated UI is not producing output. It is knowing whether the output is true to the claim. Kinex Motion is built for that gap: a model writes the explanation, and Kinex decides whether the explanation is well formed, internally consistent, and exportable.

## The loop

1. **Generate.** Send `SYSTEM_PROMPT` and a user request to the host model. Kinex provides the prompt, the JSON Schema, and the tool description; it does not call a model, store keys, or manage conversations.
2. **Validate.** Check structure and semantics together. Unknown fields are rejected, text is treated as plain text and escaped, and document-wide ID and reference integrity is enforced.
3. **Repair.** Send the invalid text back with `buildRepairPrompt(modelText, errors)`. The model re-emits the whole object and targets the reported paths. Kinex never quietly guesses.
4. **Export.** Compile the validated document to canonical `data-kx` HTML, a self-contained HTML artifact, JavaScript-free animated SVG, or an embeddable snippet.

## A worked example: checkout p99

The repository records one full pass: the request, an invalid model output, the repaired document, and the exported artifacts. The invalid file has a duration outside the allowed range and a reference to a node named `gc` that does not exist. Validation reports both with JSON Pointer paths:

```json
{
  "ok": false,
  "errors": [
    {
      "code": "E_DURATION_RANGE",
      "path": "/figures/0/duration",
      "message": "duration must be a finite number between 100 and 10000 milliseconds."
    },
    {
      "code": "E_DANGLING_REF",
      "path": "/figures/0/inputs/2",
      "message": "Reference \"gc\" does not name a node in this figure."
    }
  ]
}
```

The repaired document validates, then compiles and exports. This is the repaired figure, rendered as ordinary HTML:

<figure class="kx-motion kx-motion--aggregate" data-kx="aggregate" data-kx-inputs="ai-pool,ai-cache,ai-gc" data-kx-target="ai-p99" data-kx-duration="1400">
  <div class="kx-motion-stage kx-motion-stage--aggregate">
    <div class="kx-inputs">
      <div class="kx-node kx-node--input" id="ai-pool">
        <span class="kx-node-title">Pool capped at 20</span>
        <span class="kx-node-meta">changed Monday</span>
      </div>
      <div class="kx-node kx-node--input" id="ai-cache">
        <span class="kx-node-title">Cache cold after deploy</span>
      </div>
      <div class="kx-node kx-node--input" id="ai-gc">
        <span class="kx-node-title">GC pause after deploy</span>
      </div>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="ai-p99">
      <span class="kx-node-title">p99 3x</span>
    </div>
  </div>
  <figcaption>A smaller pool and a cold cache multiplied queueing in the same hour.</figcaption>
</figure>

## Guarantees and limits

- **Offline and deterministic.** Schema, prompts, fixtures, evaluator, and MCP server use Node built-ins and existing package dependencies. Artifacts embed their runtime and stylesheet; no external fonts, scripts, or network requests are added.
- **Strict by design.** Unknown fields are rejected. All text is treated as plain text and escaped on output. Duplicate IDs, dangling references, unused nodes, self-references, and invalid aggregate arity are rejected.
- **Static artifacts only.** HTML, JavaScript-free animated SVG, and an embed. There is no video output, arbitrary keyframes or easing, and no custom primitive in `schemaVersion: 1`.
- **Versioned.** Adding a primitive or changing the contract requires a new `schemaVersion`. The schema and core validator reject unknown fields rather than guessing.
- **No model invocation.** Kinex does not call an LLM, store keys, or manage conversations. The host model is responsible for generation; Kinex validates, builds repair prompts, compiles, and exports.

## Surface area

| Piece | Where it lives | How to reach it |
| --- | --- | --- |
| JSON Schema | `src/motion/ai/schema/motion-spec.schema.json` | `kinex-motion schema` |
| System prompt | `src/motion/ai/prompts.js` | `kinex-motion prompt` |
| Golden fixtures | `tests/fixtures/motion-ai/` | `kinex-motion eval` |
| MCP server | `src/motion/ai/adapter.js` | `kinex-motion mcp` |
| Worked example | `examples/explanation-layer/` | `node examples/explanation-layer/build.mjs` |

The MCP server over stdio exposes `kinex_motion_validate`, `kinex_motion_compile`, and `kinex_motion_export`. Semantic failures come back as tool results with `isError: true`, not as protocol errors.

## Try the loop

```sh
kinex-motion validate examples/explanation-layer/ai/checkout-p99-invalid.json
kinex-motion validate examples/explanation-layer/ai/checkout-p99.json
kinex-motion eval
```

A valid document can be inspected with `kinex-motion compile`, then exported with `kinex-motion export <file> --format html|svg|embed`. See the [motion guide](/motion/) for the three primitives and the [documentation](/docs/#ai) for the CLI surface.
