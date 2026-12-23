# Theme Author Guide

Themes control layouts, partials, page-level CSS, and tokens. Kinex ships two
official themes inside the package and lets sites install local theme packages
into `themes/<id>/`.

| Id | Name | Notes |
| --- | --- | --- |
| `default` | Kinex Default | Single-column reading theme built on the shared design system |
| `paper` | Kinex Paper | Editorial paper theme: serif masthead with double rules, drop-cap prose, warm paper tokens and a dark paper scheme |

Both can be selected with `kinex theme use <id>` without installing anything.

## Resolution order

The active theme id comes from `site.json` (`theme`, default `"default"`).
Theme ids must be lowercase letters, digits, and hyphens, starting with a
letter or digit.

1. `themes/<id>/theme.json` in the site — an installed theme always wins.
2. `themes/<id>/theme.json` inside the Kinex package — built-in themes.
3. Otherwise the build fails: `Theme "<id>" is not installed or built in.`

Installing a theme whose id is `default` or `paper` shadows the built-in theme
of the same id for that site. `kinex theme list` lists installed themes and
all built-in themes not shadowed by an installed one, with `(built-in)` on
built-in entries and `*` next to the active theme.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Theme package layout

```
themes/<id>/
├─ theme.json        Manifest and setting declarations (required)
├─ tokens.css        Token overrides (optional but recommended)
├─ layouts/          Required layouts, all as .html
│  ├─ base.html
│  ├─ index.html
│  ├─ archive.html
│  ├─ post.html
│  ├─ page.html
│  └─ 404.html
├─ partials/         Optional Liquid partials by bare file name
├─ locales/          Optional interface dictionaries, e.g. en.json, zh.json
├─ assets/           Copied recursively to dist/assets/
└─ preview.png       Optional preview image (not used by build)
```

`theme add` checks `theme.json`, validates the manifest, and verifies that all
six required layouts exist. It does not download remote packages.

Theme interface strings can live in `locales/<code>.json`. The loader picks the
dictionary matching the current locale code or language tag, then falls back to
`en`, then to the first dictionary. It is exposed to layouts as `t`; missing
keys render as empty output.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## `theme.json`

```json
{
  "id": "paper",
  "name": "Kinex Paper",
  "version": "0.1.0",
  "description": "An editorial paper theme with serif typography and a warm reading surface.",
  "engine": "^0.1.0",
  "settings": {
    "logoText": { "type": "text", "default": "Kinex Paper" },
    "tagline": { "type": "text", "default": "Notes on systems, caches, and the web." },
    "accent": { "type": "color", "default": "#1F4E8C" },
    "accentDark": { "type": "color", "default": "#8FB4E3" }
  }
}
```

Validation rules:

- `id` — required lowercase alphanumeric id with hyphens; must match the
  directory name.
- `name` — required non-empty string.
- `version` — required non-empty string.
- `description` — optional metadata.
- `engine` — optional semver range describing which engine versions the theme
  supports. The loader compares it against the running engine and refuses to
  build with a message naming both versions. Supported shapes: `0.1.6`,
  `^0.1.6`, `~0.1.6`, `>=0.1.0`, `>=0.1.0 <0.3.0`, and `*`.
- `settings` — optional object. Each entry is `{ "type", "default", … }`.
  `type` is one of `text`, `color`, `number`, `boolean`, `url`; a declaration
  without `type` is treated as `text`. Optional bounds: `maxLength` for text,
  `min`/`max` for numbers. Defaults are validated when the theme loads, so a
  theme cannot ship a default that its own declaration rejects.

Settings merging:

1. Every declared setting receives its default.
2. `site.json`'s `settings` object overrides declared keys, and each override
   is validated against the declared type.
3. Unknown keys in `site.json` are ignored with a warning.
4. The merged object is available to templates as `settings` (and as
   `site.settings`).
5. Settings are re-resolved on every build, so editing `site.json` — by hand
   or from the admin UI — takes effect on the next build without a restart.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Templates and layouts

Templates use LiquidJS with the directives supported by Kinex:
`{{ expression }}`, `{% for %}`, `{% if %}`, and `{% include "partial.html" %}`,
plus Liquid filters. Partials live in `partials/` and are included by bare file
name.

For each page, Kinex renders the requested layout (`index`, `archive`, `post`,
`page`, or `404`), then wraps the result in `layouts/base.html` with the layout
output available as `content`:

```liquid
<!-- layouts/base.html -->
<!doctype html>
<html lang="{{ site.language }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ page.title }} · {{ site.title }}</title>
  <link rel="stylesheet" href="/design/tokens.css">
  <link rel="stylesheet" href="/design/base.css">
  {% if theme.tokensUrl %}
  <link rel="stylesheet" href="{{ theme.tokensUrl }}">
  {% endif %}
  <link rel="stylesheet" href="/assets/theme.css">
</head>
<body class="theme-paper">
  {% include "header.html" %}
  <main id="main">{{ content }}</main>
  {% include "footer.html" %}
</body>
</html>
```

Layout files receive:

```js
{
  site: {
    title, description, language, url, menu,
    settings, year, locale
  },
  theme: {
    id, name, version, description, dir,
    manifest, settings, tokens, tokensUrl
  },
  settings: { /* merged theme defaults + site.json overrides */ },
  locale: {
    code, label, lang, prefix, isDefault
  },
  locales: [
    { code, label, lang, prefix, isDefault }
  ],
  t: { /* current locale's theme dictionary */ },
  page: {
    title, date, content, url, tags, summary,
    slug, description, kind, eyebrow, layout,
    isHome, locale, alternates
  },
  posts: [
    { slug, title, url, date, summary, tags, kind }
  ],
  tokens: { /* parsed token name -> value map */ },
  helpers: {
    url(path),   // site-relative URL helper
    asset(path)  // asset URL helper
  }
}
```

`page.kind` distinguishes `home`, `archive`, `post`, `page`, and `404`;
`page.layout` names the layout being rendered. The index and archive layouts
also receive the published posts list. In `base.html`, `content` is the
rendered layout HTML.

`page.alternates` lists `{ code, label, lang, prefix, url, isDefault, current }`
for every configured locale, suitable for a language switch and `hreflang`
links. If the current page has no translation, the alternate URL is that
locale's home.

`page.headings` lists the section headings the kernel found in the rendered
article, as `{ level, id, text }` in document order. It covers `h2` and `h3`;
a heading without an `id` gets a slug (duplicates get `-2`, `-3`, …), and an
existing `<a id="…"></a>` anchor is reused rather than duplicated. Use it to
build a chapter rail or a table of contents:

```liquid
{% if page.headings.size > 0 %}
<ol class="chapter-rail" data-md-chapters>
  {% for heading in page.headings %}
  <li class="chapter-item" data-level="{{ heading.level }}">
    <a href="#{{ heading.id }}">{{ heading.text }}</a>
  </li>
  {% endfor %}
</ol>
{% endif %}
```

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Menus

`site.menu` is already localized and prefix-adjusted for the active locale.
Each entry carries `label`, `url`, and two runtime fields the kernel adds:
`index` (its position) and `current` (`true` when the entry matches the page
being rendered). Entries under the same `group` also receive a shared
`groupLabel`. Every field `site.json` declares survives normalization, so a
theme can use any of them:

| Field | Type | Use |
| --- | --- | --- |
| `label` / `labels` | string / object | Menu text, or a locale map of it |
| `url` | string | Destination (prefix-adjusted per locale) |
| `description` / `descriptions` | string / object | One-line description under the label |
| `icon` | string | A token the theme maps to an SVG (not a URL) |
| `group` / `groups` | string / object | Section heading shared by adjacent entries |
| `children` | array | One level of sub-entries with the same fields |

Group headings are shared automatically: declare `groups` on the first entry
of a section and the remaining entries with the same `group` inherit it.

Each entry also carries a `trail` flag on the page being rendered when the
page URL is *under* the entry URL, so a theme can mark both the exact match
(`current`) and the containing section (aria-current ancestry). The `signal`
theme uses this to keep the section open while the reader is inside it.

Do not rely on `theme.tokens` for values that change under
`prefers-color-scheme: dark`. The parsed tokens map is a convenience; use CSS
custom properties in `tokens.css` for theme-aware styling.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Tokens and dark mode

Design tokens are layered in this order:

1. `/design/tokens.css` from the shared design system.
2. `tokens.css` from the active theme, copied to `/assets/theme-tokens.css`.
3. `/assets/theme.css` from the theme's `assets/` directory.

Because the theme token file loads after the design tokens, a theme can
override any design token in its `:root` block. It **must also declare its own
dark-scheme values** inside `@media (prefers-color-scheme: dark)`, or the
dark-mode values in `/design/tokens.css` will win for any token the theme does
not redeclare.

Example `tokens.css`:

```css
:root {
  --paper: #f6f1e6;
  --paper-2: #efe7d8;
  --card: #fffdf8;
  --ink: #221f1a;
  --muted: #6a6257;
  --line: #d9cebb;
  --accent: #1f4e8c;
  --signal: #1f4e8c;
  --font-sans: "Iowan Old Style", Palatino, Georgia, serif;
  --measure: 43rem;
}

@media (prefers-color-scheme: dark) {
  :root {
    --paper: #141310;
    --paper-2: #1c1a16;
    --card: #1f1c17;
    --ink: #ece5d6;
    --muted: #a79c89;
    --line: #3a342b;
    --accent: #8fb4e3;
    --signal: #8fb4e3;
  }
}
```

If `tokens.css` is present, `theme.tokensUrl` is `/assets/theme-tokens.css`.
If absent, `theme.tokensUrl` is `null` (or empty/falsy in Liquid) and no token
stylesheet is copied.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Per-site colors and inline overrides

Themes commonly expose `accent` and `accentDark` settings. A site can override
them in `site.json`:

```json
{
  "settings": {
    "accent": "#FF3B1F",
    "accentDark": "#FF8A70"
  }
}
```

To make both modes use the site override, set CSS custom properties from the
merged settings in `base.html`, for example:

```liquid
<style>
  :root { --accent: {{ settings.accent }}; --signal: {{ settings.accent }}; }
  @media (prefers-color-scheme: dark) {
    :root { --accent: {{ settings.accentDark }}; --signal: {{ settings.accentDark }}; }
  }
</style>
```

Place this after the stylesheet links so it overrides both the design tokens
and the theme's `tokens.css`. Escape or validate user-provided values if they
are not trusted; theme settings are treated like site configuration.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Assets and styles

- Any file under `themes/<id>/assets/` is copied recursively to
  `dist/assets/`. A theme stylesheet is normally `assets/theme.css`, linked as
  `/assets/theme.css`.
- Additional theme scripts under `assets/` are copied and can be loaded from
  `base.html`. The official site's Signal theme contributes no behaviour
  script: menu state, page transitions, chapter highlighting, scroll reveals,
  and the snap stack all belong to the engine runtime below, so a theme cannot
  end up binding the same control twice. The one script Signal does carry is a
  few lines in `<head>` that read the `kinex:transition` session flag and set
  `html.is-entering` before first paint; a flag that decides the first paint
  has to be read synchronously in `<head>`, which is why it cannot move into
  the deferred runtime.
- Two runtimes are injected by the engine, not by themes: `explain-motion`
  (only on pages with real figures) and `motion-director` (every page, because
  the section menu and page transitions are site chrome). A theme styles their
  output but must not depend on either: with JavaScript off, the menu is a
  plain `<nav>` of links and the chapter rail a plain `<ol>`.
- Hook the runtime through markup rather than duplicating it:
  `data-md-menu` / `data-md-menu-toggle` for the menu, `data-md-particles` on a
  canvas, `data-md-parallax` and `data-md-magnetic` for optional depth, and
  `data-md-count` for numbers. The runtime writes `data-md-tier`
  (`minimal` / `low` / `standard` / `high`) on `<html>`; use it as a CSS hook
  when a theme has an effect that should only appear on capable hardware.
- A shared-element transition needs a name, not a script: put
  `data-md-shared-name="<unique>"` on the element that should travel between
  pages. The runtime hands the navigation to
  `document.startViewTransition` when it exists and falls back to the theme's
  own veil otherwise.
- **Scroll hijack is opt-in per page.** Put `data-md-snap` on each full-screen
  section (two or more on a page) and the runtime will advance exactly one
  section per gesture — wheel, `PageDown`, `Shift+↑/↓` — instead of letting a
  flick drift half a section. It turns itself off under
  `prefers-reduced-motion`, on touch, and on the `minimal`/`low` tiers, and it
  always releases on `Escape`, on an in-page `#` link, on reaching the first or
  last section, and on a visible exit control. Theme side that means three
  things: leave the fixed-height clamping to CSS — Signal's `html.md-snap`
  rules give each panel `min-height: 100dvh` and drop panels that are taller
  than the viewport out of the snap — style the `html.md-snap` state and let
  that class be the only switch, and include an exit button marked
  `data-md-snap-exit` (Signal puts a progress readout in
  `data-md-snap-progress`). Anything that must keep native scrolling inside a
  snap panel — a menu, a code block, a table, a custom scroller — is either a
  `pre`/`table`/`.site-menu` or gets `data-md-snap-free`.
- **Responsive safeguards are not yours to override.** `design/default/base.css`
  ends with a block that stops header items shrinking below their content,
  stops the document scrolling sideways (`body { overflow-x: clip }`, not
  `hidden`, so sticky headers survive), and keeps touch targets at 2.75rem
  under `(pointer: coarse)`. A theme stylesheet can add to those rules but
  cannot remove them; only replacing the `design` plugin does.
- Keep CSS self-contained: no external fonts, CDN links, or remote images.
  Use system font stacks and inline or copied assets.
- Write selectors against the shared design tokens when possible so dark mode
  and future themes remain coherent.
- Support `@media (prefers-reduced-motion: reduce)`; Kinex's design rules
  require motion to collapse and controls to remain functional.
- Keep focus styles visible and hit targets usable.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Designing a theme

- `base.html` defines the document skeleton, stylesheet order, and skip link.
  Keep `{{ content }}` in a `<main>` element.
- Each layout renders its page type. Common patterns in the official themes:
  index hero plus post cards, archive listing, article with `.prose`, ordinary
  page, and a helpful 404 with a link home.
- Partials keep header, footer, and cards reusable.
- Share the design system's base styles for long-form content (`.prose`), and
  layer theme-specific typography in `assets/theme.css`.
- Add `class` names on body or wrappers (for example `theme-paper`) so page
  styles stay scoped and debuggable.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Testing a theme

1. Create the package directory with `theme.json`, six layouts, and (if used)
   `tokens.css`, partials, and `assets/`.
2. Put it under the site's `themes/<id>/` or point `kinex theme add` at it.
3. Run `kinex theme use <id>`.
4. Run `kinex check` and `kinex build`.
5. Inspect the built output: HTML structure, `/assets/theme.css` and
   `/assets/theme-tokens.css` links, token values, focus and reduced-motion
   styles, and pages without posts (404).
6. Switch `site.json` settings to confirm overrides and dark-scheme behavior.
7. Check widths the design system now guards: 340px, 420px, and 760px, plus
   desktop. Nothing in the header may overlap or push the page sideways, and
   every control stays at least 44px tall on a touch viewport.
8. If the theme uses `data-md-snap`, reload mid-page, press `Escape`, click an
   in-page anchor, and tab to the exit control — each must return the page to
   ordinary scrolling immediately, and the choice must survive a page change
   in the same session.

The built-in themes live in `themes/default/` and `themes/paper/` and are good
reference implementations. `themes/paper/` shows a full token override with a
dark block, custom layouts and partials, and a page stylesheet.

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Limits

- No remote theme registry or marketplace. `theme add` copies a local
  directory only.
- `theme add` does not overwrite an existing installation; remove the
  directory first if re-installing a local package.
- Themes cannot define new plugin contracts or run build-time JavaScript. For
  build features, write a site plugin under `plugins/<id>/`. Typed settings and
  the `engine` range are the whole configuration surface.
