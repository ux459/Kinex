# Explanatory Motion

Kinex includes a small, self-contained explanatory-motion layer for figures in
content. It is made of four parts:

- `src/plugins/explain-motion.js` — the bridge from the build pipeline to the browser assets.
- `src/runtime/kinex.js` — a zero-dependency browser script exposing the `cause`, `flow`, and `aggregate` primitives.
- `src/runtime/explain-motion.css` — layout and animation styles for figures, nodes, and overlays.
- `src/plugins/check-explain-motion.js` — build/`check`-time validation using the same rules as the runtime.

There is no JavaScript framework, no npm package shipped to the site, and no
runtime dependency beyond the browser APIs used when available.

## How the assets are delivered

`explain-motion` provides the `explain-motion` contract:

```js
{
  scriptUrl: "/assets/kinex.js",
  stylesheetUrl: "/assets/explain-motion.css",
  primitives: ["cause", "flow", "aggregate"],
  defaultDuration: 1100,
  minDuration: 100,
  maxDuration: 10000
}
```

During `kinex build`:

1. In `build:beforeWrite`, the plugin inspects each rendered page. If the page contains a real tag with a `data-kx` attribute, it inserts:

   ```html
   <link rel="stylesheet" href="/assets/explain-motion.css">
   <script src="/assets/kinex.js" defer></script>
   ```

   The stylesheet goes before `</head>`; the script goes before `</body>`.
   Pages without motion markup are not modified at all.
2. In `build:afterWrite`, if any built page uses motion, `src/runtime/kinex.js`
   and `src/runtime/explain-motion.css` are copied to
   `dist/assets/kinex.js` and `dist/assets/explain-motion.css`.

The detection looks for a tag-shaped `<... data-kx...>` in rendered HTML, so
escaped examples such as `&lt;figure data-kx="cause"&gt;` in code blocks are
ignored. The tag test requires `data-kx` to be followed by whitespace, `=`, `>`,
or `/`, so attributes like `data-kx-state` on their own do not trigger asset
loading.

If `explain-motion` is disabled in `site.json`, neither the injection nor the
asset copy runs. The figure markup stays in the output as plain HTML.

The runtime assets are addressed from the site root (`/assets/...`). Sites
deployed under a sub-path are not currently supported by this runtime.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Markup contract

A motion figure is an ordinary HTML container. The container carries the
primitive and references descendant elements by `id`. The simplest complete
example is a `cause` figure:

```html
<figure class="kx-motion kx-motion--cause"
        data-kx="cause"
        data-kx-from="kx-expire"
        data-kx-to="kx-miss"
        data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="kx-expire">
      <span class="kx-node-title">One hot key expires</span>
      <span class="kx-node-note">The cached value is gone</span>
    </div>
    <div class="kx-node kx-node--target" id="kx-miss">
      <span class="kx-node-title">100,000 misses</span>
      <span class="kx-node-note">All racing to the database</span>
    </div>
  </div>
  <figcaption class="kx-caption">
    Cause: a single expiry releases a burst of concurrent reads.
  </figcaption>
</figure>
```

Markdown content should surround raw HTML blocks with blank lines so the
Markdown parser passes the whole figure through as HTML.

### Attributes

| Attribute | Required | Applies to | Meaning |
| --- | --- | --- | --- |
| `data-kx` | yes | container | Primitive name: `cause`, `flow`, or `aggregate` |
| `data-kx-from` | yes | `cause`, `flow` | Single id of the source element |
| `data-kx-to` | yes | `cause`, `flow` | Single id of the destination element |
| `data-kx-via` | no | `flow` | One or more intermediate ids; must not repeat, and must not include from or to |
| `data-kx-inputs` | yes | `aggregate` | Two or more input ids |
| `data-kx-target` | yes | `aggregate` | Single id of the result element; must not be one of the inputs |
| `data-kx-duration` | no | all | Animation duration in milliseconds, 100–10000; default 1100 |

List-valued attributes (`data-kx-via`, `data-kx-inputs`) accept ids separated by
commas, spaces, or both. Single-valued attributes must contain exactly one id.

The runtime also owns these control/state attributes on the container:

| Attribute | Set by | Meaning |
| --- | --- | --- |
| `data-kx-state` | runtime | `idle`, `playing`, `done`, or `invalid` |
| `data-kx-runs` | runtime | Number of times playback has started |
| `data-kx-invalid` | runtime | First validation error, present only on invalid figures |

Any other attribute starting with `data-kx-` on the container is reported as
unknown.

### Ids and scoping

- Reference ids are resolved only inside the same figure container.
- Each referenced id must exist and be unique within that figure. Duplicate
  ids are reported even when only the first would be used.
- Elements inside a nested `[data-kx]` container do not count as references for
  the outer figure.
- **Nested motion containers are not supported.** A figure containing another
  `[data-kx]` descendant is invalid and reported with:
  `Nested [data-kx] containers are not supported; use one primitive per figure.`
- Use prefixes such as `kx-` to keep ids unique across the page even though the
  runtime scopes references to each figure.

### Primitive semantics

- **`cause`** — from one element to another. Draws the connecting track, sends
  sparks from source to target, and pulses a ring at the target.
- **`flow`** — a route through optional `via` stops. Draws a polyline through
  from → via… → to with a travelling comet, finishing at the destination.
- **`aggregate`** — two or more inputs converging on a target. Draws one track
  per input, sends sparks from each input to the target, and pulses the target.

The default markup classes used by `src/runtime/explain-motion.css` are
`kx-motion`, `kx-motion-stage`, `kx-node`, `kx-node--source`,
`kx-node--target`, `kx-node-title`, `kx-node-note`, `kx-caption`, and
are conventions, not required by validation; layout geometry
comes from the actual rendered boxes.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Runtime behaviour

### Initialisation and auto-play

`kinex.js` runs after the page is parsed (`defer`). On load it calls
`init(document)`. If the document is still loading, it waits for
`DOMContentLoaded`. `init(root)` is idempotent: a container is tracked in an
internal `WeakSet` and processed at most once.

For each top-level `[data-kx]` container:

1. Validate it with `inspect(container)`.
2. If invalid, mark it with `data-kx-state="invalid"` and
   `data-kx-invalid="<first reason>"`, and do not play or throw.
3. If valid, set `data-kx-state="idle"` and `data-kx-runs="0"`. No button or other
   control is inserted into the figure.
4. Under `prefers-reduced-motion: reduce`, immediately call `play(container)`,
   which draws a static overlay and finishes in `done`.
5. Otherwise, observe the figure with an `IntersectionObserver` at threshold
   `0.3`. On the first intersection, the observer stops observing the figure
   and playback starts. A figure already visible in the viewport plays as soon
   as the observer reports it.
6. If no usable `IntersectionObserver` exists, or if `observe()` throws,
   playback starts immediately.

Late or duplicate observer callbacks are ignored after a figure has been
handled.

### Playback states

| State | Meaning |
| --- | --- |
| `idle` | Valid, initialised, waiting to scroll into view |
| `playing` | Overlay animations are running |
| `done` | The overlay has completed (or was completed immediately as a fallback) |
| `invalid` | Markup validation failed; no animation runs |

Each accepted call to `play` increments `data-kx-runs`. Calling `play` while an
animation is running cancels the previous run and starts a fresh one.

During an active run, `play` creates an absolutely positioned SVG overlay
`.kx-stage` inside the figure. The overlay has `aria-hidden="true"`,
`focusable="false"`, and `pointer-events: none`, so it does not intercept
clicks, links, or text selection. Calling `play` again removes old overlays
before drawing the new one, leaving at most one playback overlay.

### Graceful degradation

| Condition | Behaviour |
| --- | --- |
| `prefers-reduced-motion: reduce` | Static overlay is drawn, state becomes `done`; calling `play` again repeats the static completion. |
| Zero/invalid geometry (hidden or unlaid-out figure, or a zero-length path) | State becomes `done` without creating an overlay; no exception. |
| No `Element.animate` on the overlay SVG | The animator reports no animation, the overlay is replaced with the static frame, and state becomes `done`. |
| No `IntersectionObserver` / `observe()` throws | Playback starts immediately. |
| No `requestAnimationFrame` or no `SVGPathElement.getPointAtLength` for `flow` | The comet marker animates at the destination with the Web Animations API instead of following the path. |
| No `getTotalLength` for `flow` | The line is drawn without the stroke-dash offset animation; the comet still travels or fades at the end. |
| Invalid markup | `data-kx-state="invalid"`, `data-kx-invalid` reason set, no overlay, no throw. |
| JavaScript disabled or runtime absent | The figure remains readable HTML with its caption. |

Playback finishes after the configured duration plus a short settle timeout
and marks the container `done`. The `play` function returns `false` for invalid
or unusable input and `true` when a valid run was started.

### Public API

The runtime exports `window.KinexMotion`:

```js
window.KinexMotion = {
  inspect(container),   // validation + resolved references
  init(root),           // scan root (default document) and set up figures
  play(container),      // validate and start playback
  replay(container),    // alias of play
  primitives,           // ["cause", "flow", "aggregate"]
  defaultDuration,      // 1100
};
```

`inspect(container)` never throws on malformed markup. It returns:

```js
{
  ok: boolean,
  primitive: "cause" | "flow" | "aggregate",
  errors: string[],
  from: { id, node } | null,
  to: { id, node } | null,
  via: [{ id, node }],
  inputs: [{ id, node }],
  target: { id, node } | null,
}
```

When a reference cannot be resolved, its entry may have `node: null`. `ok` is
`true` only when `errors` is empty.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Accessibility

- Keep a visible `<figcaption>` that explains the relationship in words. The
  motion is an enhancement, not the only place the meaning lives.
- The overlay SVG is decorative and hidden from assistive technology.
- Motion is bypassed under `prefers-reduced-motion`.
- The no-JavaScript reading experience shows the same nodes and caption as
  static HTML.
- Do not rely on colour alone in node content; label source, inputs, and
  targets explicitly.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Validation and `kinex check`

`check-explain-motion` provides the `check` contract validator. It parses each
rendered page's HTML with `node-html-parser` and applies the same rules as the
runtime `inspect`:

- `data-kx` must be exactly `cause`, `flow`, or `aggregate`.
- Required reference attributes must be present and non-empty for the chosen
  primitive (for `aggregate`, `data-kx-inputs` requires at least two ids).
- Attributes belonging to other primitives, or any unknown `data-kx-*`
  attributes, are errors.
- `data-kx-duration`, when present, must be a finite number from 100 to 10000.
- Every referenced id must exist inside the same figure, outside nested
  `[data-kx]` containers; ids used in the figure must be unique.
- `from` and `to` must differ; list entries must not repeat; `via` entries must
  not repeat `from` or `to`; an `aggregate` target must not be listed as an
  input.
- Nested `[data-kx]` containers are rejected.

On a page with movement markup, validation findings are reported to the
`check` command with the rendered page path (for example
`posts/the-cache-stampede/index.html`) and the container's error messages. A
figure can produce multiple findings at once. `kinex check` prints each page
and message and exits 1 with a summary such as
`Check failed: 2 problems in 1 pages.` (the count is over all pages rendered).
`kinex build` still succeeds so the site can be previewed; the runtime marks
bad figures `invalid` rather than breaking the page.

If a page contains `data-kx` markup but the `explain-motion` plugin is
disabled, `check-explain-motion` adds a finding:

```
Page uses explanatory motion markup (data-kx), but the "explain-motion" plugin is disabled. Enable it or remove the markup.
```

`check-explain-motion` deliberately does **not** declare `dependsOn:
["explain-motion"]`, so it remains active and can report that mismatch.
Disabling `check-explain-motion` removes the validator entirely; if no other
`check` validator is enabled, `kinex check` reports
`Checked <n> pages: no check validators enabled.` and exits 0. Disabling both
leaves the markup in the output but bypasses runtime and validation.

`validateMotionHtml(html)` is exported from
`src/plugins/check-explain-motion.js` for programmatic checks; it returns an
array of English error strings (empty when valid). Escaped HTML examples in
code blocks are not treated as markup.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Styling and theming

`explain-motion.css` consumes the shared tokens from `/design/tokens.css` and
the active theme's `theme-tokens.css`: surfaces (`--paper-2`, `--line`,
`--card`), text (`--ink`, `--muted`), and accent (`--signal`, `--accent`).
Figures automatically follow the active theme and its dark-scheme tokens.
The stylesheet also respects `prefers-reduced-motion` for transitions.

The stylesheet is injected only on pages with motion markup, after theme
styles; it includes its own base figure layout and the `.kx-stage` overlay
rules. Themes can restyle `.kx-motion` and `.kx-node` classes without changing
the runtime, as long as the figure remains a positioned container and the
overlay geometry still matches the rendered boxes.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Not included

- Other motion primitives from the legacy seed demo (`branch`, `cycle`,
  `hierarchy`) are not part of Kinex.
- Nested motion containers, scroll-driven timelines, and declarative scripting
  hooks are not supported.
- The runtime performs no network requests and loads no external fonts or
  images.
