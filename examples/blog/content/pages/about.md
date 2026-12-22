---
title: About Kinex
eyebrow: About
summary: "Kinex is a static-first site builder with a small plugin kernel, installable themes, and an explanation layer. This site is its official demo."
---

Kinex is a static-first site builder for people who want to publish a clear explanation, not just a conclusion. It turns Markdown into plain static HTML, keeps themes and plugins as ordinary folders, and adds an explanatory motion layer whose figures are validated at build time.

This site is the official Kinex site and the reference example in the repository. It is built by the same `kinex build` you can run locally.

## What Kinex is

- **A small kernel with explicit contracts.** Content, Markdown, themes, checks, the dev server, and motion are plugins. The kernel owns the pipeline, not a fixed content model.
- **A theme system with real boundaries.** A theme is a folder with layouts, partials, tokens, and assets. This site runs the site-installed `signal` theme; the built-in `default` and `paper` themes remain available.
- **Bilingual routes.** English is served at `/` and Chinese at `/zh/`. The language switch links to the matching page when a translation exists, and falls back to that language's home when it does not.
- **A static-first builder.** `kinex build` writes HTML, CSS, and assets to `dist/`. There is no database or server-side runtime in the output.
- **An explanation layer.** Kinex Motion defines cause, flow, and aggregate as canonical HTML plus a strict JSON grammar. The runtime is injected only on pages that contain a real `data-kx` figure.
- **Motion at the page level.** Every page loads `/assets/motion-director.js`, which handles the section menu, the transition between pages, the chapter rail, scroll reveals, and the opt-in snap stack. The explanatory-motion runtime stays separate and still loads only where figures exist.
- **An AI interface you can verify.** A JSON Schema, prompts, 16 golden fixtures, exact error paths, offline exports, and an MCP server. Kinex does not call a model or store keys; the host model does the generating.

## What this site demonstrates

This build is a working sample of the whole stack:

- The homepage, `/motion/`, `/ai/`, and `/docs/` are rendered through the `signal` theme in English and Chinese.
- The field notes and the case study use the same static pipeline as the product pages.
- `/assets/kinex.js` and `/assets/explain-motion.css` are added only where a page has motion markup. Pages without figures do not load the motion runtime.
- `/assets/motion-director.js` and `/assets/motion-director.css` are added to every page, because the section menu and page transitions are site chrome.
- Sections marked `data-md-snap` advance one full screen per gesture, and the visible exit control drops the page back to ordinary scrolling — permanently, for the session, the moment the reader asks for it.
- Every figure here is also valid HTML on its own. View source; the fallback is the content.
- The layout's responsive safeguards come from the engine, not the theme: header items never shrink below their text, the document never scrolls sideways, and touch targets stay finger-sized on a phone.

## What v0.1.6 is not

Kinex is deliberately small, and the limits are part of the contract:

- No database, hosted admin panel, accounts, comments, or server-side rendering. The console that `kinex serve` exposes at `/__kinex` is a loopback-only build tool with no login and no client JavaScript, not a hosted back office.
- No hosted theme marketplace. Themes are local folders: built-in, site-installed, or added with `kinex theme add`.
- Three motion primitives only: cause, flow, and aggregate. No arbitrary timelines, custom keyframes, or video output.
- No model invocation inside Kinex. It supplies the schema, prompts, validator, and exports; your model does the generation.
- No claim to be an application framework. If a page needs application state, use an application.
- No always-on effects. Particles, parallax, and magnetic pointers are opt-in per element and switch themselves off on slow devices and under reduced motion; the menu, the chapters, and every word stay in the HTML.

## The shape of a build

```text
content/        Markdown posts and pages, including content/zh/
themes/signal/  layouts, partials, tokens, assets
plugins/        site-local plugins (none needed for this site)
site.json       title, menu, active theme, settings
dist/           static output
```

The repository's `docs/` directory holds the longer guides: `ARCHITECTURE.md`, `THEMES.md`, `MOTION-LAYER.md`, and `MOTION-AI.md`.

## Continue

- [Explanatory motion](/motion/) — the three primitives and the runtime contract.
- [AI interface](/ai/) — the validate/repair loop and its limits.
- [Documentation](/docs/) — commands, project shape, and quickstart.
- [Field notes](/posts/) — worked examples, including the cache stampede.
