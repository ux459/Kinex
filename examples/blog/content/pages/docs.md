---
title: "Build with Kinex"
eyebrow: "Documentation"
summary: "Quickstart, commands, project shape, the theme contract, explanatory motion, and the AI interface for Kinex v0.1.6."
---

Kinex turns a folder of Markdown, a theme, and optional plugins into static HTML. This page is the short field manual for the repository. It is also the quickstart target for the “Get started” links across this site.

## <a id="quickstart"></a>Quickstart

Run these from the repository root. `npm install` fetches the build tool's dependencies (Node 18 or newer); `npm link` puts the `kinex` and `kinex-motion` commands on your PATH.

```sh
npm install
npm link
cd examples/blog
kinex check
kinex build
kinex dev
```

`kinex check` renders the site in memory and validates content contracts without writing `dist/`. `kinex build` writes the static site. `kinex dev` serves it at `http://127.0.0.1:3100/` and rebuilds when source files change. Use `kinex dev --port 3101` to pick another port. You can also call the CLI directly with `node bin/kinex.js <command>`.

## <a id="commands"></a>Commands

| Command | What it does |
| --- | --- |
| `kinex build` | Generate `dist/` from the current site. |
| `kinex dev` | Build, serve locally, and rebuild on change. Supports `--port <port>`. |
| `kinex check` | Render in memory and validate content contracts. Writes nothing. |
| `kinex theme list` | List installed themes and built-in themes. |
| `kinex theme add <dir>` | Copy a local theme package into `themes/<id>/` and check its manifest and layouts. |
| `kinex theme use <id>` | Switch `site.json` to an installed or built-in theme. |
| `kinex plugin list` | List plugins with their contract, source, and enabled state. |
| `kinex plugin disable <id>` | Disable a plugin in `site.json`. |
| `kinex plugin enable <id>` | Re-enable a disabled plugin in `site.json`. |

`kinex theme add` copies local directories; it does not download from a registry. A site-installed theme under `themes/<id>/` takes precedence over a built-in theme with the same id.

## <a id="structure"></a>Project shape

```text
site.json              title, menu, active theme, settings
content/
  pages/               Markdown pages → /<slug>/
  posts/               Markdown posts → /posts/<slug>/
  zh/
    pages/             Chinese pages → /zh/<slug>/
    posts/             Chinese posts → /zh/posts/<slug>/
themes/
  signal/              active site-installed theme
plugins/               site-local plugins (optional)
public/                files copied to the site root
dist/                  generated HTML, CSS, and assets
```

Posts and pages use YAML front matter. `title` is required in practice; `date`, `summary`, `description`, `eyebrow`, and `tags` are optional. Each locale gets its own archive: `/posts/` and `/zh/posts/` list the posts for that language. A build also writes `404.html` and `zh/404.html`.

This site enables English and Chinese through the `i18n` block in `site.json`. English stays at the root; Chinese lives under `/zh/`. Default-locale content can live directly under `content/` or under `content/<locale>/`; other locales use `content/<locale>/posts/` and `content/<locale>/pages/`. Interface strings live in `themes/signal/locales/en.json` and `zh.json`.

## <a id="themes"></a>Themes

A theme is a folder:

```text
themes/signal/
  theme.json           id, name, version, settings
  layouts/             base, index, archive, post, page, 404
  partials/            reusable Liquid fragments
  locales/             theme interface strings (en.json, zh.json)
  tokens.css           theme-level design tokens
  assets/theme.css     layout, menu, and chapter-rail styling
```

A theme must provide the six required layouts. `theme.json` declares which settings the theme accepts; only declared settings are passed through to templates. `site.json` selects the active theme. Tokens and CSS are layered after the shared `design/default/` tokens and base stylesheet, and files under `assets/` are copied into `dist/assets/`.

Themes can ship JSON dictionaries under `locales/`, for example English and Chinese. Layouts read the current language's strings through `t`; a missing dictionary falls back to `en` or the first available one.

This site runs the site-installed `signal` theme under `themes/signal/`. It is not built into the Kinex package. The built-in `default` and `paper` themes remain available through `kinex theme list` and `kinex theme use`.

## <a id="motion"></a>Explanatory motion

Motion figures are raw HTML in Markdown. A figure declares one primitive and names its nodes:

```html
<figure class="kx-motion kx-motion--cause" data-kx="cause"
        data-kx-from="ttl-zero" data-kx-to="miss-storm">
  <div class="kx-motion-stage"> ... </div>
  <figcaption>One expiry, every waiter.</figcaption>
</figure>
```

The three primitives are `cause`, `flow`, and `aggregate`. IDs must be unique in a page and every `from`, `via`, `to`, `inputs`, and `target` reference must resolve. `kinex check` validates the figures with the same rules the runtime uses. The build injects `/assets/kinex.js` and `/assets/explain-motion.css` only on pages that contain a real figure. Pages without one do not load the runtime.

The runtime provides static HTML fallback content and a `prefers-reduced-motion` path. The animation is never the only carrier of meaning.

A second runtime moves the page around the content. The `motion-director` plugin injects `/assets/motion-director.js` and `/assets/motion-director.css` into every page and copies both to `dist/assets/`:

| Hook | What it does |
| --- | --- |
| `data-md-menu` / `data-md-menu-toggle` | Section menu: opens, closes on Escape, mirrors `aria-expanded`. |
| shared element | A click on an internal link is handed to `document.startViewTransition` when available, so the clicked menu entry travels between pages; otherwise the theme's veil runs. |
| `data-md-particles` | A canvas point field that pauses offscreen and while the tab is hidden, and skips silently when `getContext("2d")` is unavailable. |
| `data-md-parallax` | Writes `--md-progress` / `--md-shift` from scroll position (high tier only). |
| `data-md-magnetic` | Moves a button toward the pointer (high tier only). |
| `data-md-count` | Counts up on first intersection; the authored number stays in the HTML. |
| `data-md-chapters` | Marks the chapter the reader is inside with `aria-current`. |
| `data-md-snap` / `data-md-snap-exit` | Opts a page into the snap stack and gives the reader a visible way out. |

Capability tiers are written to `data-md-tier` on `<html>` from `hardwareConcurrency`, `deviceMemory`, `connection.effectiveType`, and `connection.saveData`: `minimal`, `low`, `standard`, `high`. Particles need `standard` or `high`; the scroll stage and magnetic pointers need `high`. `prefers-reduced-motion: reduce` overrides the tier and registers no timers.

Signal contributes no behaviour script of its own: menu state, transition interception, chapter highlighting, scroll reveals, and the snap stack all live in the engine runtime above. The theme styles their output and nothing more. The one line of script it does carry is a tiny `<head>` snippet that reads a session flag before first paint, so the entrance veil does not flash.

Sections marked `data-md-snap` turn the page into a snap stack: one wheel gesture, `PageDown`, or `Shift+↓` advances exactly one full-screen section instead of drifting half a section. `Escape`, an in-page `#` link, the first or last section, and the visible exit control all release it immediately, and the choice is remembered for the session. It never switches on under reduced motion, on touch, or on low-capability tiers.

The standalone motion CLI works with JSON specifications:

| Command | What it does |
| --- | --- |
| `kinex-motion validate [file]` | Validate a JSON motion document against the schema and semantic rules. Omit `file` for stdin. |
| `kinex-motion compile [file]` | Compile JSON, Markdown, or motion HTML to canonical HTML. Supports `--out <path>` and `--type <type>`. |
| `kinex-motion export [file] --format <format>` | Write an offline artifact with `--format html`, `--format svg`, or `--format embed`. Supports `--out <path>`. |
| `kinex-motion schema` | Print the JSON Schema. |
| `kinex-motion prompt` | Print the system prompt. |
| `kinex-motion eval [fixtures-dir]` | Run the golden fixture evaluation. |
| `kinex-motion mcp` | Run the MCP stdio server. |

`kinex check` validates in-page figures; `kinex-motion validate` validates JSON documents. Both are part of the same contract. See [Motion that explains](/motion/) for the three primitives.

## <a id="ai"></a>AI interface

Kinex Motion ships a JSON Schema, prompt builders, 16 golden fixtures, exact error codes with JSON Pointer paths, and an MCP server with three tools: `kinex_motion_validate`, `kinex_motion_compile`, and `kinex_motion_export`.

The supported loop is generate → validate → repair → export. A host model produces a spec; Kinex validates it; validation errors are returned to the model as repair input; a repaired spec can be compiled and exported offline. Kinex does not call a model, store API keys, or manage conversations.

The worked example lives under `examples/explanation-layer/`. See [Motion an AI can validate](/ai/) for the output, the repair loop, and the limits.

## <a id="limits"></a>Limits

Kinex v0.1.6 is intentionally narrow:

- No database, hosted admin panel, accounts, comments, or server-side rendering. The console at `/__kinex` while `kinex serve` runs is a loopback-only build tool with no login and no client JavaScript, not a hosted back office.
- No hosted theme marketplace; themes are local folders.
- No model invocation inside Kinex.
- Three motion primitives only, with no arbitrary keyframes, custom easing, or video output.
- No client application framework. Kinex injects only two runtimes (explanatory motion, site chrome); a theme may ship a small script of its own, and the engine's responsive safeguards ship with the design system rather than with the theme.

## <a id="source"></a>Source guides

The repository's `docs/` directory contains the longer references: `ARCHITECTURE.md`, `THEMES.md`, `MOTION-LAYER.md`, and `MOTION-AI.md`. This site is the reference example that exercises the build, the `signal` theme, and the motion layer together.
