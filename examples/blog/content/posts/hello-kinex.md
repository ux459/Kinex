---
title: "Hello, Kinex"
date: "2026-12-01"
summary: "A short note on what the official Kinex site is: plain Markdown, a site-installed theme, and a static build you can host anywhere."
tags: ["kinex", "static-sites"]
---

This site is the official Kinex site and the reference build in the repository. There is no database and no server runtime: content lives in Markdown files, a theme package decides how it looks, and `kinex build` writes a plain `dist/` folder of HTML and CSS.

## What powers this page

- `site.json` sets the site title, menu, active theme, and theme settings.
- `content/posts/*.md` holds posts; `content/pages/*.md` holds standalone pages.
- The site-installed `signal` theme in `themes/signal/` supplies the layouts, partials, tokens, and stylesheet.
- The shared Kinex design system in `design/default/` supplies the base tokens and components.

This post has no motion figures, so it does not load the motion runtime. The [homepage](/), the [motion guide](/motion/), the [AI guide](/ai/), and [The Cache Stampede](/posts/the-cache-stampede/) do. Content, Markdown, themes, the design system, the dev server, and motion all run through plugin contracts. The same contract and hook interface is open to plugins placed in a site's own `plugins/` directory.

Read [The Cache Stampede](/posts/the-cache-stampede/) for a longer example with tables, code, quotes, task lists, and three live figures. The [documentation](/docs/) covers the commands, the theme contract, and the quickstart.
