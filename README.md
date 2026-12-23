# Kinex

Kinex is a **static-first site builder** with **installable themes** and an **everything-is-a-plugin** architecture. A site is a folder of Markdown files, a `site.json`, a theme, and optional site plugins. `kinex build` turns it into plain HTML and CSS that can be hosted anywhere — no database, no server runtime, and no runtime dependencies in the generated output.

> Status: **v0.1.6**. The kernel, plugin framework, default design system, two built-in themes (`default` and `paper`), optional site i18n, explanatory motion runtime and validation, `check` command, example site, and `build` / `dev` / `serve` / `check` / `theme` / `plugin` commands are implemented, plus a production-shaped static server, a build-report panel, and a loopback-only admin console with a content editor, theme/plugin switching, and per-locale feeds, sitemaps and robots.txt. The standalone explanation motion layer (`kinex-motion`, AI interface, deterministic offline exports) and its demo are also implemented. The test suite has 219 passing tests. v0.1.6 adds three things: engine-level **responsive safeguards** that a theme cannot remove, an opt-in one-section-per-gesture **scroll hijack** with four escape routes, and three site-chrome defect fixes — header control overlap, blank content after a page transition, and width imbalance (see [Site chrome motion](#site-chrome-motion)). It also strengthens the explanation-layer animations and removes the replay control.

## Why Kinex

- **Content is files.** Posts and pages are Markdown with YAML front matter. No database and no hosted admin panel — the only editing surface is the loopback-only console that `kinex serve` exposes at `/__kinex`.
- **Output is static.** A build produces `dist/` with HTML, CSS, and copied assets only.
- **Everything is a plugin.** The kernel only finds the site, runs the plugin registry, dispatches stages and contracts, and logs. Content loading, Markdown, templates, themes, design tokens, assets, the dev server, explanatory motion, checking, and every CLI command are atomic plugins — and site plugins use the same interface.
- **Installable and built-in themes.** A theme is a folder with `theme.json`, Liquid layouts, partials, and a stylesheet. Two themes ship inside the package: `default` (signal orange, single column) and `paper` (warm editorial serif). Install your own with `kinex theme add`, switch with `kinex theme use`.
- **Bilingual output when configured.** An `i18n` block produces locale-prefixed routes, per-locale archives and 404 pages, language-switch links, and `hreflang` alternates. Theme dictionaries supply the interface strings.
- **A real design system.** Tokens, shared components, and page patterns live in `design/default/` and are shared by themes. Light and dark both work, with system fonts only and reduced-motion support.
- **Explanatory motion in the content.** Raw HTML figures with `data-kx` markup get a zero-dependency browser runtime, graceful degradation, and build-time validation via `kinex check`.
- **Generous build dependencies, zero output dependencies.** The generator leans on mature libraries (unified/remark, LiquidJS, yaml, commander, chokidar, node-html-parser); the generated site does not ship them.

## Quick start

From this repository:

```sh
npm install
npm link                 # or: npm install -g .
cd examples/blog
kinex check              # validate markup without writing dist/
kinex build              # builds examples/blog/dist
kinex dev                # serves on http://127.0.0.1:3100/ and rebuilds on change
kinex serve              # serves the built dist/ on http://127.0.0.1:3110/ with production caching
```

You can also run the CLI without linking it: `node ../../bin/kinex.js build` from a site directory.

A minimal site looks like this:

```
my-site/
├─ site.json
├─ content/
│  ├─ posts/hello.md
│  └─ pages/about.md
├─ themes/<id>/          Installed themes (optional; built-in themes are fallbacks)
├─ plugins/<id>/         Site plugins (optional)
├─ public/               Copied verbatim into dist/
└─ dist/                 Generated output
```

## Site configuration (`site.json`)

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `title` | string | — (required) | Site title |
| `description` | string | `""` | Default meta description and home-page lead |
| `language` | string | `"en"` | Fallback `<html lang>` when `i18n` is absent |
| `url` | string | `""` | Canonical site URL (stored for templates) |
| `theme` | string | `"default"` | Active theme id (installed or built in) |
| `menu` | `{label, url, labels?, description?, descriptions?, icon?, group?, groups?, children?}[]` | `[]` | Navigation; `labels`/`descriptions`/`groups` map locale codes to text; `icon` is a theme token; `children` is one level of sub-entries |
| `settings` | object | `{}` | Overrides for the active theme's declared settings |
| `i18n` | object | absent | Optional locale definitions; see "Bilingual sites" below |
| `plugins` | object | `{}` | Per-plugin options; `false` disables a plugin |
| `disabledPlugins` | string[] | `[]` | Site-plugin ids the kernel skips at discovery. The admin console writes this field when you toggle a site plugin; `plugins: {"<id>": false}` disables an *official* plugin instead |

Example:

```json
{
  "title": "Kinex Notes",
  "description": "Notes on systems, caches, and the web.",
  "language": "en",
  "url": "https://example.com",
  "theme": "paper",
  "menu": [
    {
      "label": "Posts",
      "url": "/posts/",
      "description": "Short notes on systems.",
      "icon": "note",
      "group": "read",
      "groups": { "en": "Read", "zh": "阅读" },
      "children": [{ "label": "The Cache Stampede", "url": "/posts/the-cache-stampede/" }]
    },
    { "label": "About", "url": "/about/", "group": "read" }
  ],
  "settings": { "accent": "#1F4E8C", "accentDark": "#8FB4E3" },
  "plugins": { "dev-server": { "port": 3100 } }
}
```

### Bilingual sites (`i18n`)

Add an `i18n` block to generate locale-prefixed routes, per-locale archives and
404 pages, language-switch links, and `hreflang` alternates:

```json
{
  "i18n": {
    "defaultLocale": "en",
    "locales": [
      {
        "code": "en",
        "label": "EN",
        "lang": "en",
        "prefix": "",
        "messages": { "archiveTitle": "Notes", "notFoundTitle": "Page not found" }
      },
      {
        "code": "zh",
        "label": "中文",
        "lang": "zh-Hans",
        "prefix": "/zh",
        "messages": { "archiveTitle": "笔记", "notFoundTitle": "页面未找到" }
      }
    ]
  }
}
```

- Content for the default locale lives at `content/posts/` and
  `content/pages/` (or under `content/<defaultCode>/`). Other locales use
  `content/<locale>/posts/` and `content/<locale>/pages/`.
- `prefix` defaults to `""` for the default locale and `/<code>` for others.
  Prefixes must be unique.
- Menu entries can add `"labels": { "zh": "动效" }`. A locale can override
  `title`, `description`, `settings` (only theme-declared keys), and
  `messages.archiveTitle`, `messages.archiveDescription`, and
  `messages.notFoundTitle`.
- Themes supply interface strings from `themes/<id>/locales/<code>.json`.
  Each page gets `locale`, `locales`, `t`, and `page.alternates`; language
  links fall back to the locale home when a translation is missing.
- Kinex does not perform `Accept-Language` redirects or machine translation;
  the language switch is an ordinary link between static pages.

## Content

- Posts: `content/posts/<slug>.md` → `/posts/<slug>/`
- Pages: `content/pages/<slug>.md` → `/<slug>/`
- Localized posts and pages: `content/<locale>/posts/...` and
  `content/<locale>/pages/...` → `/<locale>/...`
- Listings: home `/` and archive `/posts/`; plus `/404.html`
- Front matter is YAML: `title`, `date`, `tags`, `draft`, `summary`, `description` (`draft: true` entries are skipped)
- Markdown is full GFM via unified/remark: tables, task lists, strikethrough, autolinks, and footnotes, plus fenced code blocks
- Raw HTML in Markdown is passed through so figures and components can be embedded; content is trusted source, not user input. Leave a blank line before and after a raw HTML block such as a `<figure>`.

```md
---
title: "The Cache Stampede"
date: "2026-12-20"
summary: "How one expired key takes down the database."
tags: ["caching", "systems"]
---

Body text with **GFM**.
```

## Commands

| Command | Purpose |
| --- | --- |
| `kinex build` | Generate `dist/` from the current site |
| `kinex dev [--port <port>]` | Build, serve `dist/` locally, and rebuild when source files change |
| `kinex serve [--port <port>] [--host <host>] [--dir <dir>] [--build] [--open]` | Serve an existing `dist/` the way production would: real cache headers, conditional requests, Range support. No watching, no rebuild loop. Defaults to port 3110 on `127.0.0.1` |
| `kinex check` | Render the site in memory and validate content contracts without writing `dist/` |
| `kinex theme list` | List installed themes and all built-in themes |
| `kinex theme add <dir>` | Copy a theme package into `themes/<id>/` |
| `kinex theme use <id>` | Switch this site to an installed or built-in theme |
| `kinex plugin list` | List plugins with their contract, source, and enabled state |
| `kinex plugin disable <id>` / `enable <id>` | Toggle a plugin in `site.json` |

The CLI searches upward from the current directory for `site.json`, so commands work from subdirectories of a site. `--help` and `--version` work anywhere.

### `kinex serve` and the local console

`dev` and `serve` are deliberately different tools, and they default to different ports so both can run at once (`dev` on 3100, `serve` on 3110). `dev` rebuilds on change and is for authoring. `serve` does not watch anything and answers with the caching behaviour a static host would use: documents get `cache-control: no-cache` plus an `ETag` (so a repeat request returns `304`), and everything under `/assets/` and `/design/` is `immutable` for a year. It supports `Range` requests (`206`), refuses to serve anything outside `dist/`, and reports request and byte counts on shutdown. `--port 0` picks a free port.

While `serve` is running, a console is available at `/__kinex`. It is server-rendered with no client JavaScript, only answers requests whose socket address is loopback, and covers:

- build facts (pages, HTML size, `dist/` size, build duration) plus the build log;
- the content list, a Markdown editor, and page creation — saving writes a `.bak` copy next to the file, rebuilds, and restores the original if the build fails;
- theme switching and site-plugin enable/disable, both written to `site.json` and rolled back if the rebuild fails.

Content paths are resolved through a single helper that refuses anything outside `content/`, so a crafted slug, section, or locale cannot escape the tree.

### Generated site files

Every build writes, per locale, `feed.xml` (newest posts first) and `sitemap.xml`, plus one `robots.txt` at the root that points at each language's sitemap. Routes are derived from the files actually written to `dist/`, so a sitemap never lists a URL that does not exist, and a page's head advertises the feed for its own language.

### `kinex check`

`check` runs the same content loading, Markdown rendering, and page rendering pipeline as a build, in memory, and then asks every enabled `check` validator for findings. It never creates, clears, or writes `dist/`.

- No findings: prints `Checked <n> pages: no problems found.` and exits 0.
- No check validators enabled (for example `check-explain-motion` is disabled): prints `Checked <n> pages: no check validators enabled.` and exits 0.
- Findings: prints each page and reason, then fails with `Check failed: <n> problem(s) in <n> pages.` and exit code 1.

Explanatory-motion validation is provided by `check-explain-motion`. It reads rendered HTML with `node-html-parser` and applies the same rules as the browser runtime (see below). If a page uses `data-kx` markup but the `explain-motion` plugin is disabled, `check` reports that mismatch instead of passing silently.

## Themes

Two official themes are built into the package:

| Id | Name | Character |
| --- | --- | --- |
| `default` | Kinex Default | Single reading column, shared design system, signal orange accent |
| `paper` | Kinex Paper | Warm editorial paper, serif masthead, double rules, drop-cap prose, light and dark paper stocks |

`kinex theme list` shows installed themes and built-in themes (marked `(built-in)`). A site-installed theme under `themes/<id>/` takes precedence over a built-in theme with the same id. `kinex theme use paper` works out of the box, without `theme add`.

A theme package:

```
themes/<id>/
├─ theme.json        Manifest + setting declarations
├─ tokens.css        Optional design-token overrides (include your own dark-scheme values)
├─ layouts/          base, index, archive, post, page, 404 (all required, .html)
├─ partials/         Included by bare file name, e.g. {% include "post-card.html" %}
├─ locales/          Optional interface dictionaries, e.g. en.json, zh.json
├─ assets/           Copied to dist/assets/
└─ preview.png       Optional preview image
```

`theme.json`:

```json
{
  "id": "default",
  "name": "Kinex Default",
  "version": "0.1.0",
  "description": "The official Kinex theme.",
  "settings": {
    "logoText": { "type": "text", "default": "Kinex" },
    "tagline": { "type": "text", "default": "Notes on systems, caches, and the web." },
    "accent": { "type": "color", "default": "#FF3B1F" }
  }
}
```

Templates are HTML + Liquid (`{{ }}`, `{% for %}`, `{% if %}`, `{% include %}`, filters). The theme renders the requested layout and wraps it in `layouts/base.html` with the layout HTML as `content`. Render context:

```js
{
  site:     { title, description, language, url, menu, settings, year, locale },
  theme:    { id, name, tokensUrl },
  settings: { /* merged theme defaults + site.json overrides */ },
  locale:   { code, label, lang, prefix, isDefault },
  locales:  [ { code, label, lang, prefix, isDefault } ],
  t:        { /* theme dictionary for the current locale */ },
  page:     { title, date, content, url, tags, summary, slug, description,
              kind, eyebrow, layout, isHome, locale, alternates },
  posts:    [ { slug, title, url, date, summary, tags, kind } ],
  tokens:   { accent: "#FF3B1F", paper: "#fbfaf7", ... },
  helpers:  { url(path), asset(path) }
}
```

Theme `assets/theme.css` is copied to `/assets/theme.css`; when the theme ships `tokens.css`, it is copied to `/assets/theme-tokens.css` and exposed as `theme.tokensUrl`. Other files under `assets/` are copied too, so a theme can ship a small script (the official site's Signal theme adds `tokens.css` and `theme.css` for its visual layer). Theme `tokens.css` loads after `/design/tokens.css`, so override `@media (prefers-color-scheme: dark)` values in your theme's tokens as well as light values. Theme ids must be lowercase letters, digits, and hyphens. Theme dictionaries fall back to `en` and then to the first available locale; missing keys render as empty output, so provide each dictionary you support.

`kinex theme add` copies a local directory (it does not download packages) and checks the manifest and required layouts. `kinex theme use <id>` sets `theme` in `site.json` and accepts installed or built-in ids. See [docs/THEMES.md](docs/THEMES.md) for the theme author guide.

## Design system

`design/default/` holds the shared, theme-independent part of the look:

- `tokens.css` — CSS custom properties: paper/ink/muted/line surfaces, signal orange `#ff3b1f`, type scale, rhythm, radii, shadows, motion durations/easing, reading measure (`--measure: 44rem`), and a dark-scheme block.
- `base.css` — base element styles and shared components: `.kx-btn`, `.kx-card`, `.kx-tag`, `.kx-callout`, `.kx-caption`, plus long-form `.prose` styles for headings, code, tables, quotes, task lists, figures, and footnotes. Its final block, **Responsive safeguards (non-optional)**, is engine-owned and cannot be removed by a theme: a theme stylesheet can only add to it. It enforces three rules that keep a layout honest at any width — header and toolbar children never shrink below their content (`[data-kx-bar] > *`, `.site-header-inner > *`), the document never scrolls sideways (`body { overflow-x: clip }`, deliberately not `hidden`, because `clip` does not create a scroll container and does not break `position: sticky`), and touch targets stay at least `2.75rem` under `(pointer: coarse)`.

Rules both themes follow: light and dark both hold up, no external fonts or resources, `prefers-reduced-motion` collapses animation and transitions, focus is always visible, and every button does something.

Each theme's `assets/theme.css` supplies layout and page patterns and consumes the tokens. `design-default` is a plugin (`design` contract), so another design plugin can replace it.

## Site chrome motion

A second runtime, `motion-director`, animates the page *around* the content — the section menu, page transitions, and ambient effects. It is injected into every page (the menu and transitions are chrome, not content) and copied to `dist/assets/`.

- **Capability tiers.** Before anything animates, the runtime reads `hardwareConcurrency`, `deviceMemory`, `connection.effectiveType`, and `connection.saveData` and writes `data-md-tier` (`minimal` / `low` / `standard` / `high`) on `<html>`. `prefers-reduced-motion: reduce` always wins over the tier.
- **Shared-element transitions.** When the browser has `document.startViewTransition`, the menu entry the reader clicked is promoted to a named view-transition element, so it travels between pages instead of the whole document just swapping. Browsers without it fall back to the theme's two-panel veil, so navigation still shows a transition and never hangs. Same-page, cross-origin, modified-click, `download`, `target`, `data-no-transition`, `mailto:`/`tel:`, and non-HTML links keep native behaviour.
- **Particles.** `<canvas data-md-particles>` draws a linked point field. It runs only on `standard`/`high` tiers, pauses when offscreen or hidden, and silently skips when `getContext("2d")` returns null — headless DOMs and text browsers never see an error.
- **Scroll stage.** `data-md-parallax` elements get a `--md-progress` / `--md-shift` pair driven by `requestAnimationFrame`, and `data-md-magnetic` buttons follow the pointer. Both are `high`-tier only.
- **Counters.** `data-md-count` keeps its authored value in the HTML and animates on first intersection; under reduced motion the static number simply stays.
- **Scroll hijack (one section per gesture).** When a page marks at least two sections `data-md-snap`, `setupScrollHijack()` turns the page into a snap stack: one `wheel` gesture, `PageDown`, or `Shift+↓` advances exactly one full-screen section instead of drifting half-way. It is deliberately easy to leave and never traps a reader — `Escape`, clicking any in-page `#anchor` link, a visible `[data-md-snap-exit]` control, and reaching the first or last section all release it immediately, and the release is remembered in `sessionStorage` for the rest of the session (`html.md-no-snap`). It never enables itself under `prefers-reduced-motion`, on a coarse pointer (touch devices keep their own momentum), or on the `minimal`/`low` tiers; wheel deltas are accumulated against a 42px threshold so a trackpad's fine-grained stream does not skip sections; horizontal and modifier-held scrolls are ignored; and nested scrollers (`.site-menu`, `pre`, `table`, anything marked `data-md-snap-free`) keep their native behaviour. With JavaScript off or the runtime disabled, the page is an ordinary scrolling document.

Every effect is opt-in through markup and inert without JavaScript: the menu is a plain `<nav>` of links, the chapter rail is a plain `<ol>`, and all content is in the document.

The runtime's stylesheet carries behavioural defaults only (transition timings, the canvas box, the parallax/magnetic transforms). Menu layout, chapter-rail design, and particle colours belong to the theme — see `examples/blog/themes/signal/assets/theme.css`.

## Explanatory motion

Kinex can animate explanatory figures described entirely in HTML. The `explain-motion` plugin provides `/assets/kinex.js` (a standalone, zero-dependency browser script) and `/assets/explain-motion.css`. Both are injected only into pages that contain a real tag with a `data-kx` attribute, and copied to `dist/assets/` only when such a page is built. Pages without figures load nothing extra; a site that disables the plugin gets neither injection nor assets.

Three primitives are available:

- `cause` — a directional effect from source to target (sparks travel along the from→to vector, then a ring pulses at the target).
- `flow` — a route through optional `via` stops (polyline draws in, a comet travels each segment to the destination).
- `aggregate` — two or more inputs converge on a target (tracks draw in, sparks fly from every input, the target pulses).

Example figure:

```html
<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="kx-expire" data-kx-to="kx-miss" data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="kx-expire">
      <span class="kx-node-title">One hot key expires</span>
    </div>
    <div class="kx-node kx-node--target" id="kx-miss">
      <span class="kx-node-title">100,000 misses</span>
    </div>
  </div>
  <figcaption class="kx-caption">Cause: one expiry releases a burst of concurrent reads.</figcaption>
</figure>
```

| Attribute | Applies to | Meaning |
| --- | --- | --- |
| `data-kx` | container | Primitive: `cause`, `flow`, or `aggregate` |
| `data-kx-from` | `cause`, `flow` | Single source element id inside the figure |
| `data-kx-to` | `cause`, `flow` | Single destination element id inside the figure |
| `data-kx-via` | `flow` (optional) | Comma- or space-separated intermediate ids, excluding from/to |
| `data-kx-inputs` | `aggregate` | Two or more input ids, comma- or space-separated |
| `data-kx-target` | `aggregate` | Single target id, not one of the inputs |
| `data-kx-duration` | all (optional) | Animation duration in milliseconds, 100–10000 (default 1100) |

Referenced elements are found by `id` inside the same figure, ignoring nodes inside nested `[data-kx]` containers. Nested motion containers are not supported; use one primitive per figure. Ids must be unique within a figure. Unknown `data-kx-*` attributes and attributes belonging to another primitive are invalid.

Behaviour:

- The runtime validates each container and marks it: valid figures start `idle` or `playing` (with `data-kx-runs` counting plays), and malformed figures get `data-kx-state="invalid"` plus `data-kx-invalid="<first reason>"`. Invalid markup never throws and never animates.
- Valid figures auto-play when scrolled into view; no replay button is created. `window.KinexMotion.play(container)` (also exposed as `replay`) restarts playback with a clean overlay and increments `data-kx-runs`.
- Playback starts when the figure scrolls into view (IntersectionObserver, threshold 0.3, observed once). Without a usable IntersectionObserver it starts immediately. A figure that is already visible plays automatically.
- Under `prefers-reduced-motion: reduce`, or when geometry is zero (unlaid-out/hidden content), the figure finishes immediately in `done` state. When the Web Animations API (`Element.animate`) is missing, the ending frame is drawn statically and marked `done`. None of these cases throws.
- The overlay is an absolutely positioned, `aria-hidden` SVG inside the figure; pointer events pass through to the content. Without JavaScript the figure remains readable HTML and captions stay visible.
- The runtime exposes `window.KinexMotion = { inspect(container), init(root), play(container), replay(container), primitives, defaultDuration }`. `inspect` returns `{ ok, primitive, errors, from, to, via, inputs, target }` with references as `{ id, node }` entries; `play` returns false for invalid markup.

Why the caption matters: keep nodes and a `<figcaption>` readable without motion; the animation is an enhancement, not the only carrier of meaning. `kinex check` validates the same rules at build time, and `build` itself still succeeds when markup is invalid so authors can preview the rest of the site.

See [docs/EXPLAIN-MOTION.md](docs/EXPLAIN-MOTION.md) for the complete markup contract, runtime semantics, accessibility notes, and validation rules.

## Explanation motion layer (KX-M1)

Kinex also ships a **standalone explanation motion layer** that does not need a site or a `site.json`. It turns a strict JSON document into validated explanatory figures and deterministic offline artifacts. Its canonical HTML uses the same `data-kx` markup and browser runtime as the section above, so site pages and standalone exports share one contract.

```sh
kinex-motion validate examples/explanation-layer/specs/retry-storm.json
kinex-motion export examples/explanation-layer/specs/retry-storm.json --format svg --out retry-storm.svg
kinex-motion eval tests/fixtures/motion-ai
kinex-motion schema
kinex-motion prompt
kinex-motion mcp
```

Without linking the package, run the same commands with `node bin/kinex-motion.js ...`.

- **Validated model.** `schemaVersion: 1`, 1–12 figures, each `cause`, `flow`, or `aggregate` with 2–12 nodes. The vocabulary is closed; unknown fields are rejected with stable `E_*` error codes and JSON Pointer paths. Every figure in the AI contract must carry a `caption` stating its claim.
- **Deterministic offline exports.** Canonical `data-kx` HTML, a standalone HTML page (inline runtime and stylesheet), a JavaScript-free animated SVG, and an embeddable HTML snippet. No external fonts, scripts, images, or stylesheets are referenced.
- **AI/Agent interface.** A JSON Schema (draft 2020-12), system and repair prompts, 16 golden fixtures (8 valid, 8 invalid), `evaluateFixtures`, and an MCP stdio server exposing `kinex_motion_validate`, `kinex_motion_compile`, and `kinex_motion_export`. Kinex itself never calls a model and stores no keys.
- **Killer demo.** Three scenarios (one per primitive) plus an AI generate → validate → repair → export story live in [examples/explanation-layer/](examples/explanation-layer/). Open its `index.html` offline, or regenerate everything with `node examples/explanation-layer/build.mjs`.

Normative model and export contract: [docs/MOTION-LAYER.md](docs/MOTION-LAYER.md). AI interface guide: [docs/MOTION-AI.md](docs/MOTION-AI.md). The layer deliberately excludes video/MP4 output, custom primitives, and arbitrary keyframes; additions require a new `schemaVersion`.

## Plugins

The kernel does four things: locate and validate the site, build the plugin registry (order, enable/disable, dependencies), dispatch stage hooks and contract resolution, and log. Everything else is a plugin.

### Manifest and module

A site plugin lives in `plugins/<id>/`:

```json
{
  "id": "reading-time",
  "name": "Reading time",
  "contract": "content-transform",
  "entry": "index.js",
  "dependsOn": []
}
```

`index.js` default-exports `apply(ctx)`:

```js
export default function apply(ctx) {
  ctx.hooks.on("content:transform", (entry) => {
    if (entry.kind === "post") {
      const words = entry.body.split(/\s+/).length;
      entry.frontmatter.summary = `${Math.ceil(words / 200)} min read — ` +
        (entry.frontmatter.summary || "");
    }
    return entry;
  });
}
```

`ctx` provides `kernel`, `pluginId`, `options` (the plugin's `site.json` entry), `siteDir`, `config`, `paths`, `logger`, `hooks`, `provide(contract, impl)`, `resolve(contract)`, and `command({ name, description, configure })`.

### Contracts

| Contract | Capability | Official plugin |
| --- | --- | --- |
| `command` | CLI subcommands | `command-build`, `command-dev`, `command-serve`, `command-theme`, `command-plugin`, `command-check` |
| `content-source` | Read content entries | `content-files` |
| `content-transform` | Pre-process entries (hook-only) | `frontmatter-yaml` |
| `markdown` | Markdown → HTML (`render(source, { file })`) | `markdown-gfm` |
| `template-engine` | Template renderer (`createRenderer({ root, partials })`) | `template-liquid` |
| `theme` | Theme metadata, settings, tokens, rendering | `theme-default` |
| `design` | Design tokens and base CSS | `design-default` |
| `assets` | Static asset copying | `asset-copy` |
| `server` | Local preview server (`start({ dir, port })`) | `dev-server` |
| `preview-server` | Production-shaped static server (`start({ dir, port, host })`; cache headers, conditional requests, Range, `serve:request` hook) | `serve-server` |
| `build-report` | Build facts panel injected into pages | `build-report` |
| `admin-ui` | Loopback console routes on the preview server | `admin-ui` |
| `content-editor` | Console content list, editor, and page creation with path containment | `content-editor` |
| `engine-console` | Console theme switching and site-plugin enable/disable | `engine-console` |
| `explain-motion` | Motion asset URLs, primitives, duration limits | `explain-motion` |
| `motion-director` | Site-chrome runtime URLs, capability tiers, transition and effect names | `motion-director` |
| `check` | Content/contract validators | `check-explain-motion` |

If two enabled plugins provide the same contract, loading fails with an explicit message; disable one in `site.json` (`"plugin-id": false`). A disabled plugin is not applied, and commands or builds that depend on a missing contract fail with a message naming the contract.

The `motion-director` contract exposes `{ scriptUrl: "/assets/motion-director.js", stylesheetUrl: "/assets/motion-director.css", tiers, transitions, effects }`. The `explain-motion` contract exposes `{ scriptUrl: "/assets/kinex.js", stylesheetUrl: "/assets/explain-motion.css", primitives, defaultDuration: 1100, minDuration: 100, maxDuration: 10000 }`. A `check` validator is a plugin implementing `ctx.provide("check", { name, validate({ kernel, pages }) })` that returns an array of findings (or `{ findings }`); each finding has `{ pluginId, page, selector, message }`. `check-explain-motion` runs both the disabled-plugin check and HTML validation; it is intentionally not declared as depending on `explain-motion`, so it can still report a page whose markup remains while the runtime plugin is disabled.

### Stages

Build: `plugins:ready` → `build:start` → content load and `content:transform` (each entry) → Markdown rendering → `render:page` (each page; handlers set `payload.html`) → clear `dist/` → `build:beforeWrite` (explain-motion injects the stylesheet and deferred script into pages using figures; motion-director injects the site-chrome runtime into every page; build-report injects its panel) → write `dist/` → `build:afterWrite` (design, theme assets, public files, and motion assets copied; site-feeds writes `feed.xml`, `sitemap.xml`, and one root `robots.txt`) → `build:done`.

`kinex check` runs the same plugin registry and render pipeline in memory but does not run build hooks or write anything.

`serve` answers from an existing `dist/` through the `preview-server` contract, and it runs the `serve:request` hook before touching the filesystem — that is how the console at `/__kinex` takes ownership of its own routes.

### Official plugins

`content-files`, `frontmatter-yaml`, `markdown-gfm`, `template-liquid`, `design-default`, `theme-default`, `asset-copy`, `explain-motion`, `check-explain-motion`, `motion-director`, `dev-server`, `serve-server`, `build-report`, `content-editor`, `engine-console`, `site-feeds`, `admin-ui`, `command-build`, `command-dev`, `command-serve`, `command-theme`, `command-plugin`, `command-check` — 23 in total. All are enabled by default; `theme-default` loads after `template-liquid` and `design-default` via `dependsOn`. Toggle any of them with `kinex plugin disable <id>` / `enable <id>`. Disabling `explain-motion` removes the runtime and stylesheet injection and assets; disabling `check-explain-motion` leaves `kinex check` with no motion validator; disabling `motion-director` removes the site-chrome runtime (section menu behaviour, shared-element transitions, particles, scroll stage) but leaves the static menu and all content visible; disabling `serve-server` removes `kinex serve` and with it the console, because the console mounts on that server's `serve:request` hook.

## Example site

[examples/blog/](examples/blog/) is the official Kinex site and the reference output: 18 pages across English and Chinese, including the homepage, motion, AI, docs, about, two field notes per language, a localized archive, and a 404 page for each locale. It runs the site-installed `signal` theme. English stays at the root and Chinese at `/zh/`; the language switch links matching pages.

These pages load `/assets/kinex.js` and `/assets/explain-motion.css` because they contain real motion figures: the homepage, the motion page, the AI page, and [The Cache Stampede](examples/blog/content/posts/the-cache-stampede.md) in both languages. Other pages do not load the motion runtime. Every page loads `/assets/motion-director.js` for the section menu, page transitions, the chapter rail, and scroll reveals.

Build and validate it:

```sh
cd examples/blog
kinex check
kinex build
```

## Development

```sh
npm install
npm test        # node --test tests/*.test.mjs, 219 tests
```

Requirements: Node.js 18 or newer (ESM package). Build dependencies are `unified`, `remark-parse`, `remark-gfm`, `remark-rehype`, `rehype-stringify`, `liquidjs`, `yaml`, `commander`, `chokidar`, and `node-html-parser` (for motion validation). `happy-dom` is a dev dependency for runtime tests. None of these ship to a generated site.

Tests are split across fifteen files (219 tests in total):

- `tests/build.test.mjs` — example build, CLI listing, missing contracts/`site.json`, local theme install and switch, site plugins, and the dev server.
- `tests/explain-motion.test.mjs` — runtime behaviour under `happy-dom`: all three primitives, replay, reduced motion, zero geometry, missing `animate`, missing/throwing `IntersectionObserver`, auto-init, and 14 invalid-markup cases.
- `tests/site-features.test.mjs` — motion asset injection scope, copied runtime assets, `kinex check` success/failure/disabled-plugin cases, the built-in `paper` theme and theme-id safety, validator unit cases, and the Signal theme's page-transition, scroll-reveal, and reduced-motion script behaviour.
- `tests/motion-director.test.mjs` — capability tiers, the canvas-less particle path, reduced-motion shutdown, the high-tier scroll stage, menu state, and the runtime stylesheet contract.
- `tests/i18n.test.mjs` — English/Chinese route generation, language alternates, localized menus and 404/archive pages, missing-translation fallback, and locale configuration validation.
- `tests/motion-core.test.mjs` — the standalone motion model, semantic validation, normalization, Markdown ```kx fences, and HTML import.
- `tests/motion-export.test.mjs` — standalone HTML, JavaScript-free SVG, and embed exports, determinism, and runtime behaviour under `happy-dom`.
- `tests/motion-cli.test.mjs` — the `kinex-motion` commands, stdin/stdout, exit codes, and package bin wiring.
- `tests/motion-ai.test.mjs` — JSON Schema, prompts, the 16 golden fixtures, the fixture evaluator, and the MCP stdio server.
- `tests/motion-adversarial.test.mjs` — XSS/escaping, hostile JSON, count limits, determinism, and protocol edge cases.
- `tests/console.test.mjs` — front-matter split/rejoin, content-path containment, XML escaping, feeds listing only real pages newest-first, and per-locale feed/sitemap/robots output.
- `tests/serve.test.mjs` — production cache headers and document revalidation, `Range` requests, refusal to serve outside the root, and `serve --build`.
- `tests/admin-ui.test.mjs` — the console's real build facts with no client script, the rebuild button, and refusal of non-loopback requests.
- `tests/build-report.test.mjs` — the panel appearing on every page with real disk sizes, working without scripting, and idempotent injection.
- `tests/theme-settings.test.mjs` — engine-range comparison, enforced setting types, unknown setting types, future-engine rejection, and invalid `site.json` settings.

Repository layout:

```
bin/kinex.js              CLI entry
bin/kinex-motion.js       Standalone motion CLI entry
src/kernel.js             Kernel, registry, render pipeline, build pipeline, check
src/cli.js                Commander wiring
src/site.js               site.json discovery and validation
src/hooks.js              Stage hook bus
src/plugins/              Official atomic plugins
src/motion/               Explanation motion layer: model, validation, exports, AI, CLI
src/runtime/              Browser motion runtimes: kinex.js + explain-motion.css, motion-director.js + motion-director.css
design/default/           Design tokens + base styles (shipped with design-default)
themes/default/           Built-in official theme (default)
themes/paper/             Built-in editorial theme (paper)
examples/blog/            Example site
examples/explanation-layer/  M1 demo specs, artifacts, and AI repair story
tests/                    node:test suite
docs/ARCHITECTURE.md      Design and decisions
docs/THEMES.md            Theme author guide
docs/EXPLAIN-MOTION.md    Explanatory motion contract and runtime guide
docs/MOTION-LAYER.md      Motion document model, validation, and export contract
docs/MOTION-AI.md         AI JSON Schema, prompts, golden fixtures, and MCP guide
```

## Out of scope for v1

No database, accounts, comments, e-commerce, PHP, or server-side rendering. The loopback-only console is a local build tool, not a hosted admin panel: it ships no client JavaScript, has no login, and never runs in production. Sites never run `npm install`. There is no theme or plugin marketplace, no remote installs, and no search, image processing, automatic language negotiation, or machine translation. The legacy seed demo's other motion primitives (branch, cycle, hierarchy) are not part of the design system.

## Roadmap

1. **Next** — search, image optimization, more themes and plugins, and publishing polish.
2. **Later** — third-party theme/plugin package sources, deployment adapters.

Delivered at v0.1.5: M3 theme API plus a second built-in theme (`paper`); optional site i18n with localized routes, menus, archives, 404 pages, and theme dictionaries; M4 explanatory motion (`explain-motion` runtime and plugin, `check-explain-motion`, `kinex check`, and the figures in *The Cache Stampede*); and the KX-M1 standalone explanation motion layer (`kinex-motion` CLI, validated model, offline HTML/SVG/embed exports, AI schema/prompts/golden fixtures/MCP server, and the explanation-layer demo).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design record, [docs/THEMES.md](docs/THEMES.md) for theme authoring, [docs/EXPLAIN-MOTION.md](docs/EXPLAIN-MOTION.md) for site motion markup and runtime behaviour, [docs/MOTION-LAYER.md](docs/MOTION-LAYER.md) for the standalone motion model and exports, and [docs/MOTION-AI.md](docs/MOTION-AI.md) for the AI interface.
