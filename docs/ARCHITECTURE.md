# Kinex Architecture and Scope (v0.4)

> Status: implemented through v0.1.6 (M0–M4 delivered, M5 engine services and content console, v0.1.6 responsive safeguards and scroll hijack) and the KX-M1 standalone explanation motion layer (delivered 2026-12-20). Updated on 2026-12-21; supersedes v0.3.
> The repository still has no commit; the user chose to defer the first commit.

## 0. Decision Record

| Topic | Decision |
| --- | --- |
| Product form | Static-first site builder: content is files, output is pure static HTML, no database |
| Theme system | Multi-theme, installable (theme packages + theme API) |
| Template language | A: minimal directives (`{{ }}` / `{% for %}` / `{% if %}` / `{% include %}`) |
| Generator dependencies | Mature dependencies are allowed in quantity to cut development time; generated output stays zero-runtime-dependency |
| Markdown | Full GFM |
| Plugin system | Everything is a plugin, split into atomic sets |
| CLI | Global install (`npm i -g kinex`, command `kinex`) |
| Packaging | One complete npm package installs every official capability; internally each capability is its own atomic plugin under the same plugin contract |
| Package name | Use `kinex` if available on npm; otherwise a scoped package (e.g. `@kinex/cli`) |
| Legacy seed demo | Kept as part of the design system / components |
| Example article | *The Cache Stampede* lives in the example site; the README references it |
| First milestone | Documentation first, then code |

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 1. Positioning

**Kinex is a static-first site builder with its own new theme, new UI, and design system. Its capabilities are positioned as a stronger WordPress-class tool.**

| | WordPress | Kinex |
| --- | --- | --- |
| Runtime | PHP + MySQL | Node generates the site; output is pure static files |
| Content | Database | Files (Markdown + front matter) |
| Management | Online admin | Edit files + local preview |
| Themes | PHP themes | Theme packages + theme API, installable/switchable |
| Design | Every theme does its own thing | Shared design system (tokens + components) |
| Feature organization | Core + hooks + plugins | **Everything is a plugin**: a very thin kernel, all else is atomic plugins |
| Explanatory motion | External plugin | A built-in design-system plugin (three primitives + contract validation) |

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. Architecture Overview: Microkernel + Atomic Plugins

**The kernel does only four things:**

1. Site loading (locate `site.json`, read config, validate)
2. Plugin registry (discover plugins, validate manifests, order dependencies, load, lifecycle)
3. Pipeline and hook dispatch (run stages, dispatch contract contributions)
4. Logging and diagnostics (errors stay traceable, never swallowed)

**Everything else is a plugin**: content sources, front matter, Markdown/GFM, template engine, themes, asset handling, local server, the `build` / `dev` / `theme` / `plugin` / `check` commands, design tokens, explanatory motion. Every one of them is an atomic plugin that can be enabled, disabled, or replaced on its own.

### Atomic set principles

- One plugin = **one atomic capability** (single responsibility, explicit contract)
- Composite experiences are combinations of atomic plugins; no hidden logic
- The official preset is a manifest list of atomic plugins (selectable, disableable, overridable)
- Replacing any atom cannot break the others: depend only on contract interfaces, never on plugin internals
- Granularity floor: split only where a capability can be independently replaced and the split is meaningful (never one plugin per CSS property)

```
                  ┌──────────────────────────────┐
                  │         kinex kernel          │
                  │ site load · registry · hooks  │
                  └──────────────┬───────────────┘
        ┌────────────────────────┼────────────────────────┐
   Official atomic plugins   Third-party plugins      Site plugins
   content-files             content-*                plugins/
   frontmatter-yaml          template-*               (same contract)
   markdown-gfm              theme-* / check-*
   template-liquid           command-*
   theme-default             …
   asset-copy
   dev-server / command-build / command-theme / …
   design-tokens / explain-motion
```

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. Plugin Model (proposal)

### 3.1 Manifest

```json
{
  "id": "markdown-gfm",
  "name": "GFM Markdown",
  "contract": "markdown",
  "entry": "./index.js",
  "dependsOn": []
}
```

- `id` and `contract` are required; `name`, `entry` (default `index.js`), and `dependsOn` are optional
- `entry` must stay inside the plugin directory; the module default-exports `apply(ctx)`
- Discovery locations: official built-ins (shipped inside the CLI package), site `plugins/<id>/`, npm packages (later)

### 3.2 Plugin module

```js
export default function apply(ctx) {
  // Provide one capability under its contract
  ctx.provide('markdown', {
    async render(source, { file }) {
      // call the GFM pipeline here and return HTML
      return ''
    }
  })

  // And/or contribute to a pipeline stage
  ctx.hooks.on('content:transform', (entry) => entry)
}
```

- `ctx` provides: `kernel`, `pluginId`, `options` (the plugin's entry in `site.json`), `siteDir`, `config`, `paths`, `logger`, `hooks`, `provide(contract, impl)`, `resolve(contract)`, `command(definition)`
- `command(definition)` registers `{ name, description, configure(commanderCommand) }`; commands are attached to the CLI by name
- The kernel invokes plugins only through stages and contracts; it never knows plugin internals
- When several plugins provide the same contract, the kernel fails with an explicit message and requires an explicit choice (`false` in `site.json` disables one); no silent winner

### 3.3 Contracts (first batch)

| Contract | Responsibility | Official implementation |
| --- | --- | --- |
| `command` | Register CLI subcommands | `command-build`, `command-dev`, `command-serve`, `command-theme`, `command-plugin`, `command-check` |
| `content-source` | Read content entries | `content-files` |
| `content-transform` | Pre/post-process content (hook-only contract) | `frontmatter-yaml` |
| `markdown` | Markdown → HTML | `markdown-gfm` |
| `template-engine` | Compile and render templates | `template-liquid` |
| `theme` | Theme package (layouts, partials, assets, tokens, settings) | `theme-default` |
| `design` | Design tokens and base styles | `design-default` |
| `assets` | Copy/process static assets | `asset-copy` |
| `server` | Local dev server that rebuilds and watches | `dev-server` |
| `preview-server` | Production-shaped static server (cache headers, conditional requests, Range, `serve:request` hook) | `serve-server` |
| `build-report` | Build facts injected into built pages | `build-report` |
| `admin-ui` | Console routes mounted on the preview server through `serve:request` | `admin-ui` |
| `content-editor` | Console content list, Markdown editor, and page creation with path containment | `content-editor` |
| `engine-console` | Console theme switching and site-plugin toggling, with rollback | `engine-console` |
| `explain-motion` | Motion runtime asset URLs, primitives, duration limits | `explain-motion` |
| `motion-director` | Site-chrome runtime URLs, capability tiers, transition and effect names | `motion-director` |
| `check` | Contract validators returning findings | `check-explain-motion` |

`frontmatter-yaml` and `site-feeds` implement no contract: the former is hook-only (`content:transform`), the latter writes `feed.xml`, `sitemap.xml`, and `robots.txt` from `build:afterWrite`.

### 3.4 Lifecycle and hooks

```
plugins:ready
→ build:start
→ content:transform (once per entry; loading and Markdown rendering are contract calls)
→ render:page (once per page; the theme fills in `html`)
→ build:beforeWrite (explain-motion injects its stylesheet + deferred script into motion pages; motion-director injects its runtime into every page; build-report injects its panel)
→ write dist/
→ build:afterWrite (design, theme, public, and motion assets are copied; site-feeds writes per-locale feeds and sitemaps plus a root robots.txt)
→ build:done
```

`dev` runs the same pipeline around file watching and rebuilds. Plugins only listen to stage hooks; they never call other plugins directly. To use another capability they go through the contract `resolve()`.

`kinex check` runs the registry, content loading, Markdown rendering, and page rendering in memory, then asks enabled `check` validators for findings. It does not run build hooks, clear `dist/`, or write files.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. Site Project

```
my-site/
├─ site.json              Site configuration
├─ content/
│  ├─ <locale>/           Optional localized posts/ and pages/
│  ├─ posts/*.md          Posts
│  └─ pages/*.md          Pages
├─ themes/
│  └─ <id>/               Installed theme package (optional; built-ins are fallbacks)
├─ plugins/               Site-private plugins (optional)
├─ public/                Static assets copied verbatim
└─ dist/                  Generated output (deployable to any static host)
```

**A site is data, not a code project**: there is no `npm install` inside a site. The globally installed `kinex` reads `site.json` and composes the official atomic plugins for that site (plus site plugins).

```json
{
  "title": "My Site",
  "description": "…",
  "language": "en",
  "url": "https://example.com",
  "theme": "default",
  "menu": [{ "label": "Home", "url": "/" }],
  "settings": { "accent": "#FF3B1F" },
  "plugins": {
    "dev-server": { "port": 3100 },
    "markdown-gfm": {}
  }
}
```

- With no `plugins` block, the official preset applies; setting a plugin to `false` disables it (and exposes hidden dependencies quickly)
- `settings` overrides only the settings declared by the active theme's `theme.json`
- Optional `i18n` names a non-empty `locales` list and a `defaultLocale`. Locale codes are unique; prefixes default to `""` for the default locale and `/<code>` for the others. Each locale may override `title`, `description`, `settings` (theme-declared keys only), and the archive/404 text in `messages`. Menu entries may supply localized `labels`. Rendering produces one route per locale for the home, archive, 404, and each translated post or page.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. Content and Markdown

- Posts live at `content/posts/<slug>.md`; pages at `content/pages/<slug>.md`
- Front matter: YAML (`title`, `date`, `tags`, `draft`, `summary`, …), parsed by the `frontmatter-yaml` plugin in v1 before Markdown runs
- **Full GFM**: headings, paragraphs, lists, links, images, code blocks, quotes, plus tables, task lists, strikethrough, autolinks, and footnotes — via mature dependencies, not hand-rolled
- Markdown pipeline built on the unified / remark ecosystem (itself plugin-based, a good match for "everything is a plugin"):
  `remark-parse` → `remark-gfm` → `remark-rehype` → `rehype-stringify`
  (raw HTML is passed through with `allowDangerousHtml` so explanatory-motion figures survive; source content is trusted, not user input)
- HTML sanitizing, heading anchors, syntax highlighting, etc. are optional `content-transform` plugins, added later
- Routing: posts at `/posts/<slug>/`, pages at `/<slug>/`, lists at `/` and `/posts/`; tags and archives come later

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. Theme System

### 6.1 Theme package layout

```
themes/<id>/
├─ theme.json       Manifest + settings declarations
├─ tokens.css       Design token overrides
├─ layouts/         base / index / post / page / archive / 404
├─ partials/        header, footer, card, and other partials
├─ assets/          Theme CSS / optional JS / fonts
└─ preview.png      Theme preview image (optional)
```

A theme is essentially an implementation of the `theme` contract (or is provided by a `theme-*` plugin), so installing/switching themes is the same mechanism as plugins.

Two themes are built into the package: `default` (Kinex Default) and `paper` (Kinex Paper, the editorial second theme). A site-installed `themes/<id>/` package shadows a built-in theme with the same id. See `docs/THEMES.md` for the author guide.

### 6.2 `theme.json`

```json
{
  "id": "default",
  "name": "Kinex Default",
  "version": "0.1.0",
  "engine": "^0.1.0",
  "settings": {
    "accent": { "type": "color", "default": "#FF3B1F" },
    "logoText": { "type": "text", "default": "Kinex" }
  }
}
```

### 6.3 Template syntax (decided: A)

Implemented with **LiquidJS** (Liquid syntax): minimal directives — `{{ value }}`, `{% for %}`, `{% if %}`, `{% include %}` / `{% render %}`, filters, and so on. Templates use HTML + Liquid tags and render at build time; no template engine runs in the browser. Theme assets may still ship their own CSS and small scripts.

### 6.4 Theme API (render context)

```js
{
  site:    { title, description, language, url, menu, settings, year, locale },
  theme:   { id, name, tokensUrl },   // tokensUrl is null when the theme ships no tokens.css
  settings:{ ... },                   // theme.json defaults overridden by site.json settings
  locale:  { code, label, lang, prefix, isDefault },
  locales: [ { code, label, lang, prefix, isDefault } ],
  t:       { ... },                   // theme dictionary for the current locale
  page:    { title, date, content, url, tags, summary, slug, description, kind,
             eyebrow, layout, isHome, locale, alternates },
  posts:   [ { slug, title, url, date, summary, tags, kind } ],   // summaries, all pages
  tokens:  { accent: '#FF3B1F', paper: '#fbfaf7', ... },          // parsed CSS custom properties
  helpers: { url(), asset() }
}
```

Templates receive only an explicit context and never touch the filesystem. `helpers` and context data are supplied by the kernel; templates never execute arbitrary code. Layouts are rendered through `layouts/base` (`{{ content }}` receives the page layout), and partials are included by bare file name, e.g. `{% include "post-card.html" %}`.

The theme loader reads optional interface dictionaries from `themes/<id>/locales/<code>.json` and exposes the current one as `t`, falling back to `en` and then the first dictionary. `page.locale` identifies the current locale, and `page.alternates` lists one `{ code, label, lang, prefix, url, isDefault, current }` entry per locale for the language switch and `hreflang` links. When the requested page has no translation, its alternate points at that locale's home.

### 6.5 Install and switch

- `kinex theme list` / `kinex theme add <dir or package>` / `kinex theme use <id>`
- Installation checks structure (missing required layouts, invalid manifests, etc. fail loudly). The theme loader also compares the manifest's `engine` range against the running kernel version with `engineSatisfies()`; a theme that asks for an engine newer than this one is refused at load time rather than failing later during rendering (`theme-default`). Typed theme settings are validated the same way: a value whose type does not match the declared setting fails with a message naming the setting, and a `site.json` the parser rejects fails with a message naming `site.json`.
- `theme use` updates `theme` in `site.json`
- `theme add` installs from a local directory (`themes/<id>/`); it refuses to overwrite an existing installation
- `theme use` accepts installed or built-in theme ids; built-in `default` and `paper` work without installation
- A theme `tokens.css` is copied to `/assets/theme-tokens.css` and loaded after `/design/tokens.css`; themes that override tokens also declare their own `prefers-color-scheme: dark` values
- A theme marketplace / remote source is out of scope for v1

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 7. Design System

Four layers, maintained both as documentation and as executable files (`design-default` plugin / `tokens.css`):

1. **Tokens**: paper/ink/muted text/line, signal orange `#FF3B1F`, system font stack, type scale, line height, spacing, radii, borders, shadows, motion durations and easing
2. **Base components**: button, card, tag, code block, callout, figure caption, table, navigation
3. **Page patterns**: home, post, list, 404; single-column article around 44rem
4. **Motion**: transition rules + the explanatory motion plugin (§8)

Hard rules: light and dark both work; no external fonts or resources; full degradation under `prefers-reduced-motion`; accessibility contrast and keyboard operation pass; no button that does nothing when clicked.

### 7.1 Responsive safeguards (engine-owned, non-optional)

A layout that merely *looks* right at one width is not responsive, and the failure modes are always the same three. They are therefore handled once, at the end of `design/default/base.css`, in a block a theme cannot remove: `design-default` copies that file into every build and a theme stylesheet can only add to it.

1. **Nothing shrinks below its content.** `[data-kx-bar] > *`, `.site-header-inner > *`, and `[data-kx-no-shrink]` get `flex-shrink: 0`, so a mono label can no longer overflow its own box and land on the neighbouring control. The fix for the header overlap is thus enforced globally, not just in the theme that hit the bug.
2. **The document never scrolls sideways.** `body { max-width: 100%; overflow-x: clip }`. `clip` is used deliberately instead of `hidden`: it does not create a scroll container, and applying `overflow` to `html` would make the element a scroll container and break `position: sticky` headers in themes that use them. Media elements (`img`, `svg`, `video`, `canvas`, `iframe`) take `max-width: 100%`, prose paragraphs and list items get `overflow-wrap: break-word`, and `.prose pre` and `.prose table` scroll inside their own box instead of widening the page.
3. **Touch targets stay hittable.** Under `@media (pointer: coarse)`, `button`, `.nav-cta`, `.menu-toggle`, and `a[role="button"]` get `min-height: 2.75rem` (44px, the smallest size a finger hits reliably).

The block also sets `scroll-behavior: auto` and collapses animation and transition durations under `prefers-reduced-motion`. Because these rules ship with the design plugin, a theme that tries to widen the page or shrink the header simply loses — and replacing `design-default` is an explicit opt-out, not an accident.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 8. Explanatory Motion Component (legacy seed kept)

- A standalone atomic plugin `explain-motion` providing the client script `kinex.js` + styles; the core generator does not depend on it
- Semantics live in HTML: `data-kx="cause|flow|aggregate"` plus `data-kx-from/to/via/inputs/target` and optional `data-kx-duration` (100–10000 ms, default 1100); references are `id` lookups scoped to the same figure; nested `[data-kx]` containers are unsupported
- The build injects `/assets/explain-motion.css` and a deferred `/assets/kinex.js` only into pages containing real `data-kx` tags, and copies both runtime files into `dist/assets/` only when such a page is built; disabling the plugin removes both effects
- Runtime states are `idle`, `playing`, `done`, and `invalid`; `data-kx-runs` counts plays, `window.KinexMotion.play(container)` (also exposed as `replay`) replays the figure with a clean overlay, and a figure that is already invalid is marked `data-kx-invalid` with the first reason and never throws. No replay button is inserted into figures.
- Invalid markup is rejected by `check-explain-motion` during `kinex check`; `kinex build` still succeeds so the site can be previewed, and the runtime marks bad figures invalid
- The `check` validator reads rendered HTML with `node-html-parser`, applies the same rules as the browser runtime, and reports `{pluginId, page, selector, message}` findings. It deliberately does not declare `dependsOn: ["explain-motion"]`, so it can still report pages whose `data-kx` markup remains when `explain-motion` is disabled
- Three primitives: `cause` direction (sparks follow the geometric from→to vector), `flow` path (polyline draw-in + comet passing each segment), `aggregate` convergence (inputs throw sparks at the target + overshoot)
- Playback triggers on first intersection (threshold 0.3) or immediately when no usable `IntersectionObserver` exists. Under reduced motion, playback goes straight to `done`; missing `animate`, zero geometry, or missing `IntersectionObserver` never throw; without JS the article and captions remain fully readable
- *The Cache Stampede* joins the example site as sample content (theme/component demo)

### 8.1 Standalone explanation motion layer (KX-M1)

The site-side component above stays as the browser contract. The KX-M1 layer adds a browser-free, host-independent pipeline under `src/motion/**` and `bin/kinex-motion.js`. It imports no kernel or site code; only the exporters read the existing runtime and stylesheet to inline them.

- Document model and strict semantic validation for `cause`, `flow`, and `aggregate` (`schemaVersion: 1`; `figures` required with 1–12 entries — empty is `E_REQUIRED`, more than 12 is `E_LIMIT`; 2–12 nodes per figure; captions required by the AI contract; stable `E_*` codes with JSON Pointer paths). Unknown fields are rejected.
- Canonical `data-kx` HTML rendering, Markdown ```kx fences, and import of existing motion HTML.
- Deterministic offline exports: standalone HTML page, JavaScript-free animated SVG, and embeddable HTML snippet.
- AI interface: JSON Schema (draft 2020-12), system/user/repair prompts, 16 golden fixtures, `evaluateFixtures`, and an MCP stdio server with validate/compile/export tools. Kinex never calls a model.
- Demo and AI repair story in `examples/explanation-layer/`, regenerated through the real CLI by `build.mjs`.

Contracts: `docs/MOTION-LAYER.md` (model, validation, exports) and `docs/MOTION-AI.md` (AI interface). Tests: `tests/motion-*.test.mjs` and `tests/motion-ai.test.mjs`.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 8.2 Site chrome runtime (`motion-director`)

The v0.1.3 site chrome is a second atomic plugin, `motion-director`, kept separate from the explanatory-motion component: one explains *content*, the other moves the *page*.

- `src/plugins/motion-director.js` injects `/assets/motion-director.css` and a deferred `/assets/motion-director.js` into every page (the section menu and transitions are site chrome, not page content) and copies both runtime files into `dist/assets/`
- Capability tiers (`data-md-tier` on `<html>`): `minimal` (saveData, `2g`/`slow-2g`, ≤2 cores, ≤1 GB), `low` (≤4 cores or ≤2 GB), `standard`, `high`. Reduced motion always wins over the tier
- Shared-element transitions: `document.startViewTransition` carries the clicked menu entry across the document change; browsers without it fall back to the theme's two-panel veil, so navigation is never captured without a visible transition. Same-page, cross-origin, modified-click, `download`, `target`, `data-no-transition`, `mailto:`/`tel:`, and non-HTML URLs stay native
- Particles: a `canvas[data-md-particles]` field that runs only on `standard`/`high`, pauses while offscreen and while the tab is hidden, and skips silently when `getContext("2d")` returns null (headless DOMs, text browsers)
- Scroll stage and magnetic pointers are `high`-tier only; counters render their authored value under reduced motion so no observer or frame is scheduled
- Everything is opt-in through markup (`data-md-menu`, `data-md-menu-toggle`, `data-md-particles`, `data-md-parallax`, `data-md-magnetic`, `data-md-count`, `data-md-chapters`); without JavaScript the HTML stays fully visible

### 8.2.1 Scroll hijack (one section per gesture)

Pages that mark at least two sections `data-md-snap` opt into a snap stack. `setupScrollHijack(tier)` in `src/runtime/motion-director.js` advances **one** full-screen section per gesture instead of letting a single flick drift half a section; it is a deliberate borrowing from the chimneys.ai-style full-screen storytelling page.

The design constraint is that a hijack must be escapable, so breaking out is always one gesture away:

- Triggers are `wheel`, `PageDown`/`PageUp`, and `Shift+↓`/`Shift+↑`. Wheel deltas are accumulated against a 42px threshold, and a gesture that pauses more than 260ms restarts the accumulator, so a trackpad's fine-grained stream still moves exactly one section.
- **Immediate release** on `Escape`, on clicking any in-page `a[href^="#"]` (the reader has a destination in mind), on the visible `[data-md-snap-exit]` control, and — without absorbing the gesture — on reaching the first or last section, where native scrolling takes over instead of bouncing. Releasing removes `html.md-snap` and adds `html.md-no-snap`.
- The escape choice persists for the session in `sessionStorage` (`kinex:snap`), so the reader never has to escape twice.
- **Never enabled** under `prefers-reduced-motion`, with a coarse pointer (touch momentum and rubber-banding are the platform's job), or on the `minimal`/`low` tiers.
- Horizontal and modifier-held scrolls are ignored, and nested scrollers (`.site-menu`, `pre`, `table`, and anything marked `data-md-snap-free`) keep native behaviour because the handler walks up from the event target.
- Panels taller than the viewport keep their natural height and drop out of the snap, so no section can trap a reader mid-way. The exit control doubles as a progress readout via `[data-md-snap-progress]`.

All of the visual work lives in the theme (`html.md-snap` rules in `examples/blog/themes/signal/assets/theme.css`); the engine only decides whether the class is on and which panel is current. Disabling the plugin, or running with JavaScript off, leaves an ordinary scrolling document.

Theme side: `themes/signal` renders a grouped section menu from `site.json` `menu` (`description`, `icon`, `group`, `children`), chaptered inner pages from the headings the kernel now exposes as `page.headings`, and all interactive behaviour — transition interception, menu state, chapter highlighting, scroll reveals, the snap exit control — comes from the engine runtime. The theme contributes no behaviour script of its own; the only script it carries is a few lines in `layouts/base.html` that read the `kinex:transition` session flag before first paint and set `html.is-entering`, so the entrance veil does not flash. That flag has to be read synchronously in `<head>`, which is why it cannot live in the deferred runtime.

### 8.2.2 Defects fixed in the site chrome

Three real bugs in the site chrome, each fixed at the source rather than patched per theme:

1. **Header control overlap.** In the narrow header, flex items were allowed to shrink below their content, so the `SITE SECTIONS` label overflowed its own box and landed on top of the language switch. The fix keeps every item at its intrinsic width (`flex-shrink: 0`, now also enforced engine-side by the responsive safeguards), lets the row scroll horizontally instead of colliding, and degrades in stages: at 420px the CTA keeps only its arrow, and at 340px the CTA drops out of the bar entirely because the menu panel carries a duplicate.
2. **Blank content after a page transition.** The hero container was controlled by two independent `opacity` owners: the entrance animation under `html.is-entering` and the scroll-reveal system. When `is-entering` was removed, the reveal rule's `opacity: 0` took over and the content stayed invisible until the reader scrolled. The fix is one owner per element — the hero shells are excluded from the reveal selector — plus two safety nets: anything already on screen at start is revealed on the next frame, and a 2.6s watchdog reveals everything still hidden if the observer never reports.
3. **Width imbalance.** Folded into the responsive safeguards: a flex row that shrinks past its content and a document that can be scrolled sideways are the same class of failure, so both are now blocked at the engine level instead of per theme.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 9. Dependency Policy and Choices

**Policy**: the generator/CLI side may use mature dependencies freely to gain development speed and correctness; **generated site output has zero runtime dependencies** (unless a theme explicitly ships optional JS). Before implementing, verify the latest APIs and versions of the chosen libraries via Context7.

| Purpose | Choice (candidate / confirmed) |
| --- | --- |
| Full GFM Markdown | unified + remark-parse + remark-gfm + remark-rehype + rehype-stringify (remark-gfm covers tables/task lists/strikethrough/autolinks/footnotes) |
| Template engine | LiquidJS (`{{ }}` / `{% for %}` / `{% if %}` / `{% include %}` / `{% render %}`) |
| YAML / front matter | `yaml` (front matter split and validation in the `frontmatter-yaml` plugin) |
| File matching / watching | `fs` walk for content, `chokidar` for `dev` watch |
| CLI argument parsing | `commander` |
| Config validation | Hand-written validation in `site.js` (clear error messages, no extra dependency) |
| Local server | Built into the `dev-server` plugin on `node:http` |
| HTML parsing (motion validation) | `node-html-parser` |
| Testing | Node built-in test runner (`node --test`) + `happy-dom` (dev dependency) for browser-runtime tests |

All of these are encapsulated inside their atomic plugins; authors and sites never see them.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 10. Build Pipeline

```
kinex build
  → kernel finds site.json and loads config
  → plugin registry: official preset + site plugins; validate manifests/dependencies
  → plugins:ready → build:start
  → content-source.load (content-files reads .md files)
  → content:transform (front matter via frontmatter-yaml)
  → markdown.render (remark + GFM → HTML)
  → render:page per page (theme-default renders layouts + base via template-liquid)
  → clear dist/ → build:beforeWrite (explain-motion injects stylesheet + script into motion pages; build-report injects its panel) → write pages
  → build:afterWrite (design, theme assets, public/, motion runtime assets are copied; site-feeds writes feed.xml, sitemap.xml, robots.txt) → build:done
```

- `dev`: watch content/theme/plugin/config changes → rebuild → local server (port 3100 by default, configurable via `--port` or `plugins["dev-server"].port`); live reload is a later addition
- `serve`: no watching and no rebuild; answers from an existing `dist/` with production caching (port 3110 by default, so it can run beside `dev`; `--port` overrides it). The `site.json` key `plugins["serve-server"].port` is accepted but not yet read by `command-serve` — use `--port` until that is wired up.
- `build`: full generation; output can be dropped directly onto GitHub Pages, object storage, or Nginx
- `check`: renders the same pages in memory without writing `dist/`, runs enabled `check` validators, reports every finding as `page: message`, and exits 1 if any are found. With no check validators enabled it reports `Checked N pages: no check validators enabled.` and exits 0

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 11. CLI

- Install: `npm i -g kinex` once published; during development `npm link` or `npm install -g .` from the repository root. The name `kinex` is available on the public npm registry (verified 2026-12-20).
- The kernel ships only `--help` / `--version`; concrete commands are registered by atomic plugins under the `command` contract:
  - `kinex build`, `kinex dev`, `kinex serve`, `kinex check`, `kinex theme list|add|use`, `kinex plugin list|disable|enable`
- `serve` and `dev` are separate contracts (`preview-server` vs `server`): `dev` rebuilds and watches, `serve` answers from an existing `dist/` with production caching semantics (conditional requests, immutable assets, Range). The console mounts on the same server through the `serve:request` hook and only answers on loopback.
- The standalone `kinex-motion` CLI needs no `site.json` and exposes `validate`, `compile`, `export --format html|svg|embed`, `eval`, `schema`, `prompt`, and `mcp`.
- Invocation flow: search upward from the current directory for `site.json` → load the kernel → load the official atomic plugin set + site plugins → run the matching command plugin

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 12. Milestones

| Stage | Deliverable | Acceptance |
| --- | --- | --- |
| M0 | This document (v0.4; initially v0.3, done) | User confirmed; no open direction left |
| M1 | Design system v1 + tokens.css + base component styles (done: `design/default/`) | Light/dark, narrow screens, and reduced motion all hold up |
| M2 | Kernel + plugin framework + minimal atomic set (done); `kinex build` generates a full site | `dist/` runs standalone; plugins can be disabled/replaced |
| M3 | Theme API docs + theme install/switch/settings; second built-in theme `paper` validating the API (done, v0.1.1) | Install or select a second theme and switch to it successfully (covered by `tests/site-features.test.mjs`, `docs/THEMES.md`) |
| M4 | `explain-motion` plugin + `check-explain-motion` + `kinex check` + *The Cache Stampede* figures (done, v0.1.1) | All three primitives really play, replay works, invalid markup is rejected (covered by `tests/explain-motion.test.mjs` and `tests/site-features.test.mjs`) |
| KX-M1 | Standalone AI explanation motion layer: validated model, offline HTML/SVG/embed exports, AI schema/prompts/fixtures/MCP server, demo (done, 2026-12-20) | 219 tests green; CLI works outside a site; offline artifacts reproduce byte-for-byte (covered by `tests/motion-*.test.mjs` and `tests/motion-ai.test.mjs`) |
| v0.1.5 | Content workbench: admin content list/editor/create with path containment, `.bak` backups and rollback on a failed rebuild; theme switching and site-plugin enable/disable from the console; per-locale `feed.xml`, `sitemap.xml` and a single `robots.txt`. The kernel now honours `site.json.disabledPlugins` (done, 2026-12-20) | Saving a page updates `content/` and `dist/` together; switching to `default` and back rebuilds cleanly; sitemap entries each resolve to a real `dist/` page; 219 tests green |
| v0.1.4 | Engine services: `kinex serve` (production caching, conditional requests, Range), build-report panel, loopback-only admin UI with rebuild and theme settings, typed theme settings and engine-range compatibility (done, 2026-12-20) | `serve` sends `no-cache` for documents and `immutable` for assets and answers 304/206; the panel's figures match `dist/` byte for byte; the admin UI ships no client JavaScript; 212 tests green |
| v0.1.3 | Section-menu site chrome, shared-element page transitions, motion-director runtime (tiers, particles, scroll stage, magnetic pointers, counters), chaptered inner pages (done, 2026-12-20) | Menu highlights the current chapter on all 18 routes; transitions degrade from `startViewTransition` to the veil; particles stay off under reduced motion and low tiers; 196 tests green |
| v0.1.6 | Animation strengthening and documentation refresh: engine-level responsive safeguards (§7.1), opt-in scroll hijack — one section per gesture, four escape routes (§8.2.1), three site-chrome defect fixes (§8.2.2), stronger explanation-layer easing, and removal of the replay control (done, 2026-12-21) | `build` writes 18 pages and `check` reports no problems; 219 tests green; the responsive safeguards are present in `dist/design/base.css`; the reveal fail-safe is covered by a test that asserts below-the-fold nodes keep their scroll reveal while on-screen nodes are rescued |

**Later candidates (not in this round)**: third-party plugin marketplace / remote install, remote sources for `plugin add`, site search, image processing, comments, online admin, database, deploy adapters. (RSS feeds, sitemaps, and `robots.txt` were candidates until v0.1.5 shipped them as `site-feeds`; a local console was a candidate until v0.1.4/v0.1.5 shipped it as a loopback-only build tool.)

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 13. Explicitly Out of Scope (v1)

- Database, hosted admin, accounts/permissions, comments, e-commerce. The local console is a loopback-only build tool with no login and no client JavaScript, not a hosted admin panel
- PHP runtime, dynamic server-side rendering, `npm install` inside a site
- Theme marketplace / remote sources / plugin marketplace
- Search, image processing, automatic language negotiation, machine translation
- A standalone CLI or protocol file for the legacy seed demo
- The other three primitives (branch / cycle / hierarchy)

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 14. Open Items

No blocking items. Verified during implementation (2026-12-20):

1. `kinex` is available on the npm registry; the package uses that name.
2. Dependency versions and APIs were checked via Context7 and installed from `package.json` (liquidjs 10, unified/remark 11, remark-gfm 4, rehype-stringify 10, yaml 2, commander 15, chokidar 6).
3. Added for v0.1.1: `node-html-parser` (dependency, motion validation) and `happy-dom` (dev dependency, runtime tests). KX-M1 added no dependencies; it uses Node built-ins and existing packages. The test suite runs 219 tests across fifteen files with `npm test` (`node --test tests/*.test.mjs`).
