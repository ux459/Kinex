# Explanation Layer: Research Memo (M1)

**Purpose.** Input for M1: a standalone, verifiable explanation-motion spec and compiler, an AI/Agent
interface, offline exports, and a killer demo. Scope: prior art, the niche Kinex should own, three
demos that prove it, and how M1 is measured. The executable spec lives in `docs/MOTION-LAYER.md`;
nothing here changes existing Kinex behavior.

## 0. TL;DR

- Tools split two ways: **declarative but semantically empty** (Mermaid, Graphviz, SMIL, Lottie) vs
  **expressive but unverifiable code** (D3, Motion Canvas, Manim, Remotion, v0). Neither validates
  *explanatory meaning* nor compiles to a **deterministic, offline, static artifact** - that is the gap.
- The unit of content should be an **explanatory claim** (A causes B; A flows via B to C; A, B, C
  aggregate into D), not a shape, a timeline, or a keyframe.
- A closed vocabulary + strict schema + semantic validation makes AI motion **reviewable**; three
  demos (one per primitive) plus one generate -> validate -> repair -> export story prove it.

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 1. Prior art and competitors

| Tool / format | Input model | What it solves | Verifiable / offline / AI-friendly | Gap left |
| --- | --- | --- | --- | --- |
| **Mermaid** | Text DSL to SVG ([docs](https://mermaid.js.org/syntax/flowchart.html)) | Fast diagrams in Markdown/PRs; LLM familiarity | Syntax-checked, structurally only; static SVG offline; LLM-friendly | Edges are *relations*, not claims with a mechanism; no time, no motion |
| **Graphviz DOT / D2** | Declarative graph, automatic layout | Deterministic layout of large graphs | Deterministic and offline; schema-free | Layout solved, meaning not: no roles, no sequence |
| **D3 / Observable** | Imperative JS, data joins ([d3js.org](https://d3js.org/)) | Any bespoke visualization | No schema or validator; needs a JS runtime; AI writes it, nobody can verify it | Output is *code*; correctness visible only by running |
| **Motion Canvas** | TypeScript generator functions, Canvas, editor + Vite preview ([motion-canvas.io](https://motion-canvas.io/)) | Precise code-driven animation and video | No semantic validation; renders to video frames, not documents; LLM-authored TS fails at runtime | No declarative contract, no offline artifact, no semantics |
| **Manim** | Python scenes, "animation engine for explanatory math videos" ([docs](https://docs.manim.community/en/stable/tutorials/quickstart.html)) | Best-in-class explanatory *math* animation | Heavy pipeline (LaTeX, ffmpeg); output MP4; AI-authored Python unverifiable | Video, not a document; no primitives; no build-time validation |
| **Remotion** | React components to MP4 via headless browser ([remotion.dev](https://www.remotion.dev/)) | Programmatic, parametrized video at scale | Deterministic-ish but needs browser + ffmpeg; no schema | Video only; heavy; no explanation model |
| **Lottie / Rive** | Designer JSON with formal spec + JSON Schema ([Lottie](https://lottie.github.io/lottie-spec/)); Rive: binary + state machines ([Rive](https://rive.app/blog/rive-as-a-lottie-alternative)) | Runtime-efficient UI animation by designers | Lottie schema-checkable and offline; semantics are keyframes; AI has no semantic target | Visual fidelity, not explanation; nothing says *why* |
| **SVG SMIL / WAAPI** | Declarative `<animate>` or imperative `Element.animate` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API)) | Zero-dependency motion on the web | Offline; no schema, no error model; malformed animation fails silently | Primitive-level: no semantics, no validation, no layout |
| **AI generative UI / animation** | Prompt to React or animation code, e.g. [v0](https://v0.app/) | Fast ideation, throwaway prototypes | Schema-constrained JSON is possible ([Structured Outputs](https://openai.com/index/introducing-structured-outputs-in-the-api/)) but meaning is unverified | No domain model, no validate/compile/export loop |

**The gap, in one paragraph.** Declarative formats (Mermaid, DOT, SMIL, Lottie) let a machine check
*syntax* but not whether the picture *claims* anything true; code-based tools (D3, Motion Canvas,
Manim, Remotion, v0) are expressive but checkable only by running them, and emit video or app code,
not a document. The missing middle is a **closed vocabulary of explanatory claims** with a formal
schema, a validator that rejects meaningless figures, and a compiler that emits deterministic,
offline, static artifacts - the niche.

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. Positioning for Kinex

### 2.1 The niche

**Validated explanatory motion**, not generic animation:

> Kinex turns an explanation into a machine-checked claim about cause, path, or composition, and
> compiles it into static artifacts that stay readable without JavaScript.

- **Closed vocabulary.** `cause`, `flow`, `aggregate` only. No keyframes, easing curves, or arbitrary
  CSS/JS. A new primitive means schema + validator + exporter + test, never free-form extension.
- **Meaning first.** Every figure carries a caption stating the claim in words; motion enhances,
  never carries meaning alone.
- **Host-agnostic core.** Compiler and CLI run with no `site.json`; Kinex is the reference host
  (existing `explain-motion` plugin), not a requirement.
- **Deterministic by construction.** Same spec in, byte-identical artifacts out.

### 2.2 Who uses it

- **Docs and DevRel engineers** writing post-mortems, architecture notes, "why is this slow" pages.
- **Technical writers and course authors** needing motion that survives print, PDF, and no-JS readers.
- **AI agents building documentation** (Copilot, Cursor, Claude Code, MCP clients): a target to hit.
- **Design-system teams** wanting motion with review, diff, and accessibility guarantees.

### 2.3 Why an AI/Agent needs strict schema, validation, and deterministic export

1. **A closed vocabulary shrinks the failure space.** Three primitives with required fields make
   output small and reviewable; free-form animation code can only be judged by looking.
2. **Validation must be cheap and total.** Schema plus semantic checks (dangling refs, duplicate
   ids, cycles, duration bounds, caps) run in milliseconds with no browser, so an agent can loop:
   generate, read error codes, repair, re-validate.
3. **Deterministic export makes AI output reviewable.** Byte-identical artifacts give real diffs and
   golden snapshots, so "the model regenerated it" stops being a reason to re-read everything.
4. **Offline static artifacts are the trustworthy destination.** Docs, PDFs, email, air-gapped
   machines, and reduced-motion users need output with no runtime, CDN, or render farm.
5. **The interface already exists as a standard.** [Structured Outputs](https://openai.com/index/introducing-structured-outputs-in-the-api/)
   constrains generation to a JSON Schema and [MCP](https://modelcontextprotocol.io/) is the tool
   surface, so M1 ships one JSON Schema, one `validate` tool, and one `compile`/`export` tool.

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. Killer demos

Each demo is a *claim*, not a picture: `node(id: title)`, `->` for an edge whose label carries the
mechanism.

### Demo 1: "The Retry Storm" (`cause`, attribution)

- **Explanation:** the outage was caused by the retry policy, not the slow query that triggered it;
  intuition blames the database and the figure moves the blame.
- **Structure:** `slow("One slow query", note: "1s instead of 40ms")` -> `outage("30s outage")`,
  edge label `"retries x3, no jitter"`.
- **Takeaway (10s):** "One slow second became thirty because every client retried."
- **Beats text/chart:** a latency chart shows a spike but not *who* caused it; one arrow is the argument.

### Demo 2: "Where a Cached Read Actually Goes" (`flow`, path)

- **Explanation:** a stale cache entry does not cost one lookup; it costs a detour through two extra
  hops, and that detour is where the 900ms lives.
- **Structure:** `browser("Browser")` -> `edge("CDN edge", note: "miss")` -> `app("App server")` ->
  `db("Database")`; via stops are `edge, app`; the caption names the dominant hop.
- **Takeaway (10s):** "The miss did not add a lookup, it added a round trip through the stack."
- **Beats text/chart:** a bar chart of hop durations hides the ordering that makes cost compound.

### Demo 3: "Why Signups Fell 18% in Week 32" (`aggregate`, composition)

- **Explanation:** no single cause explains the drop; four inputs converge, two overlap in the same
  days, and fixing the loudest recovers less than half.
- **Structure:** inputs `ads("Paid ads paused", note: "-6%")`, `lcp("Landing page 4.1s LCP",
  note: "-4%")`, `err("Pricing page 404", note: "-5%")`, `season("Holiday week", note: "-3%")` ->
  target `drop("Signups -18%")`, edge label `"four inputs, overlapping in time"`.
- **Takeaway (10s):** "It was not one thing; two causes overlapped and neither is a majority."
- **Beats text/chart:** a line chart invites single-cause stories; only aggregate shows *many-to-one*.

### Demo 4 (story): AI generate -> validate -> repair -> export

Request: "Explain why checkout p99 tripled on Tuesday." The agent emits spec JSON, never HTML:

```json
{ "kx": 1, "primitive": "aggregate", "title": "Why checkout p99 tripled",
  "nodes": [
    { "id": "pool",  "title": "Pool capped at 20", "note": "changed Monday" },
    { "id": "cache", "title": "Cache cold after deploy" },
    { "id": "p99",   "title": "p99 3x" } ],
  "link": { "inputs": ["pool", "cache", "gc"], "target": "p99", "label": "three inputs, same hour" },
  "caption": "A smaller pool and a cold cache multiplied queueing.", "duration": 12000 }
```

The validator rejects it without a browser and returns stable, repairable codes:

```json
{ "ok": false, "errors": [
  { "code": "E_DANGLING_REF", "path": "link.inputs[2]", "message": "unknown node id \"gc\"" },
  { "code": "E_DURATION_RANGE", "path": "duration", "message": "must be 100..10000" } ] }
```

The agent adds the missing node, sets `duration: 1400`, re-validates, compiles, and exports three
artifacts (standalone HTML, JS-free animated SVG, embeddable player) plus canonical `data-kx` HTML;
the PR diff shows the *claim* changing, not a blob of animation code.

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. Success metrics and risks

### 4.1 M1 metrics (testable, no vanity)

| # | Metric | Target | How it is measured |
| --- | --- | --- | --- |
| 1 | Golden corpus | 100% of >=16 cases (8 valid, 8 invalid), each invalid case yields exactly its expected error code, zero throws | `node --test tests/motion-*.test.mjs` |
| 2 | Determinism | Compiling any corpus spec twice yields identical SHA-256; 3 primitives x 3 formats = 9 artifacts, one command, byte-stable | Hash comparison in tests |
| 3 | Offline purity | Zero external refs (`http://`, `https://`, `@import`, remote `url(`, `<script src>`); from `file://` with JS off, all node titles and the caption are visible | Grep assertion + manual audit check |
| 4 | Round-trip | Canonical HTML -> parse -> normalized spec equals input for all valid cases | Unit test |
| 5 | Accessibility | Every export has an accessible name and text fallback; reduced motion yields the final frame, state `done` | happy-dom test |
| 6 | Agent repair loop | 8 seeded single-defect specs repaired from error codes alone in <=1 attempt; schema + instructions <=4 KB | Scripted fixture run |
| 7 | Hostile input | 12 injection cases (script tags, quotes, `javascript:`, SVG `<text>`, bidi) escaped, no executable markup | Unit test |
| 8 | Regression | Existing 39 tests pass; `kinex check` / `build` on `examples/blog` unchanged for figure-free pages | `npm test` + example-site run |

### 4.2 Risks and anti-patterns

- **R1 Layout determinism.** The runtime measures rendered boxes; offline SVG has no DOM. One
  deterministic layout must serve both preview and export, or they drift.
- **R2 Contract drift.** JSON Schema, validator, compiler, and docs diverge easily; the golden corpus
  is checked against both, and doc examples are parsed by a test.
- **R3 Validation theatre.** A schema-valid figure can still be meaningless (caption restating node
  titles, edge label "causes"): required labels, lint warnings, human review for demos.
- **R4 Primitive inflation.** Pressure for branch/cycle/hierarchy or keyframes will arrive at once;
  refusing them is what keeps the layer verifiable. A primitive lands as model + validator + exporter + tests.
- **R5 Security.** Spec text is attacker-controlled: escape by construction, no raw HTML fields, no
  URL attributes, attribute allowlist, node/ref caps.
- **R6 Scope creep into video.** Video needs a render farm and is Manim/Remotion territory; M1 stops
  at documents and embeddable artifacts.
- **R7 AI over-generation.** Caps (for example <=12 nodes, <=20 refs) enforced as validator errors,
  not silent truncation.
- **Anti-patterns:** a generic animation runtime; letting the model emit HTML instead of spec JSON;
  schema-only validation; a browser needed to export; a runtime dependency in the output; and
  positioning this as "another diagram format" - lead with the claim, not the picture.

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. References

- Mermaid: https://mermaid.js.org/syntax/flowchart.html | D3: https://d3js.org/
- Motion Canvas: https://motion-canvas.io/ | Remotion: https://www.remotion.dev/ | Manim: https://docs.manim.community/en/stable/tutorials/quickstart.html
- Lottie spec: https://lottie.github.io/lottie-spec/ | Rive: https://rive.app/blog/rive-as-a-lottie-alternative
- WAAPI (MDN): https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API
- SVG `<animate>` (MDN): https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/animate
- Structured Outputs: https://openai.com/index/introducing-structured-outputs-in-the-api/ | MCP: https://modelcontextprotocol.io/
- v0: https://v0.app/ | Project context: `README.md`, `docs/EXPLAIN-MOTION.md`, `docs/ARCHITECTURE.md`
