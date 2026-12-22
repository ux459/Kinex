---
title: "Motion that explains"
eyebrow: "Explanatory motion"
summary: "A small, strict grammar for cause, flow, and aggregate figures — plain HTML, validated at build time, and respectful of the reader's motion preferences."
---

Kinex treats motion as part of the explanation, not decoration. A figure is written as canonical HTML with `data-kx` attributes; the runtime adds the signal, progressive reveal, and a reduced-motion path. Pages without a figure do not load the runtime.

<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="mx-source" data-kx-via="mx-build,mx-runtime" data-kx-to="mx-signal">
  <div class="kx-motion-stage kx-motion-stage--flow">
    <div class="kx-node kx-node--source" id="mx-source">
      <span class="kx-node-title">Markdown + data-kx</span>
      <span class="kx-node-meta">the trigger</span>
    </div>
    <div class="kx-node kx-node--via" id="mx-build">
      <span class="kx-node-title">kinex build</span>
      <span class="kx-node-meta">checks the grammar</span>
    </div>
    <div class="kx-node kx-node--via" id="mx-runtime">
      <span class="kx-node-title">kinex.js</span>
      <span class="kx-node-meta">loaded on demand</span>
    </div>
    <div class="kx-node kx-node--target" id="mx-signal">
      <span class="kx-node-title">Motion</span>
      <span class="kx-node-meta">the signal appears</span>
    </div>
  </div>
  <figcaption>Flow: validation happens in the build, not in the browser. The runtime is fetched only when a page actually contains a figure.</figcaption>
</figure>

## Three primitives

1. **Cause** pairs one trigger with one effect. Use it for expiry, regressions, and single points of failure.
2. **Flow** orders the hops from input to outcome. Use it for request paths, pipelines, and decision trees.
3. **Aggregate** converges many inputs on one target. Use it for load spikes, compound causes, and cost blowups.

Each figure is raw HTML in Markdown. There is no component library and no client framework.

```html
<figure class="kx-motion kx-motion--cause"
        data-kx="cause"
        data-kx-from="ttl-zero"
        data-kx-to="miss-storm">
  <div class="kx-motion-stage"> ... </div>
  <figcaption>One expiry, every waiter.</figcaption>
</figure>
```

Keep the IDs unique inside a page, give every node a title, and write a caption that makes sense without the animation. The animation is an enhancement, not the only carrier of meaning.

## One grammar, checked twice

The same three primitives are described by one JSON Schema (`schemaVersion: 1`) and by the runtime's HTML contract:

- `kinex check` validates figure structure, unique IDs, references, and durations before a build ships.
- `kinex-motion validate` validates a JSON document against both the schema and the semantic rules, returning error codes and JSON Pointer paths.
- Pages with motion markup get `/assets/kinex.js` and `/assets/explain-motion.css`. Pages without it do not.

## Take it offline

```sh
kinex-motion validate spec.json
kinex-motion compile spec.json
kinex-motion export spec.json --format svg
kinex-motion export spec.json --format embed
```

A valid spec can leave the browser entirely. The HTML export embeds its runtime and stylesheet; the SVG export is JavaScript-free; the embed is a self-contained snippet. Exports are deterministic and add no network requests.

## What stays out of scope

Motion is bounded on purpose:

- Three primitives, no arbitrary keyframes or custom easing.
- No video or MP4 output.
- No charting library, analytics, or external fonts.
- No animation required to understand the figure. The canonical HTML is the source of truth.

## Try it

The [cache stampede](/posts/the-cache-stampede/) article uses cause, flow, and aggregate in one explanation. The [AI interface](/ai/) shows how a generated spec is checked and repaired. The [docs](/docs/#motion) show the commands and the theme contract.
