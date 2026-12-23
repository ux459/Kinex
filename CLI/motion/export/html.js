/* Kinex explanation motion: standalone offline HTML export. */

import fs from "node:fs";
import { escapeHtml, renderDocumentHtml } from "../core/render.js";

const runtimeUrl = new URL("../../../Theme/Website/src/runtime/kinex.js", import.meta.url);
const runtimeCssUrl = new URL("../../../Theme/Website/src/runtime/explain-motion.css", import.meta.url);

const RUNTIME_SOURCE = fs.readFileSync(runtimeUrl, "utf8");
const RUNTIME_CSS = fs.readFileSync(runtimeCssUrl, "utf8");

export const runtimeSource = RUNTIME_SOURCE;
export const runtimeCss = RUNTIME_CSS;

/* Design-token fallbacks copied from design/default/tokens.css (light + dark). */
const LIGHT_TOKENS = [
  ["--paper", "#fbfaf7"],
  ["--paper-2", "#f3f1ea"],
  ["--card", "#ffffff"],
  ["--ink", "#171614"],
  ["--muted", "#6c6a64"],
  ["--line", "#dad6cc"],
  ["--accent", "#ff3b1f"],
  ["--accent-ink", "#ffffff"],
  ["--signal", "#ff3b1f"],
  [
    "--font-sans",
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
  ],
  [
    "--font-mono",
    'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  ],
  ["--text-xs", "0.8125rem"],
  ["--text-sm", "0.9375rem"],
  ["--text-base", "1.0625rem"],
  ["--text-lg", "1.25rem"],
  ["--text-xl", "1.5rem"],
  ["--text-2xl", "2rem"],
  ["--text-3xl", "clamp(2.25rem, 6vw, 3rem)"],
  ["--leading-tight", "1.2"],
  ["--leading-base", "1.7"],
  ["--space-1", "0.25rem"],
  ["--space-2", "0.5rem"],
  ["--space-3", "0.75rem"],
  ["--space-4", "1rem"],
  ["--space-5", "1.5rem"],
  ["--space-6", "2rem"],
  ["--space-7", "3rem"],
  ["--space-8", "5rem"],
  ["--radius-sm", "6px"],
  ["--radius-md", "10px"],
  ["--radius-lg", "16px"],
  [
    "--shadow-1",
    "0 1px 2px rgba(20, 18, 12, 0.06), 0 8px 24px rgba(20, 18, 12, 0.06)",
  ],
  ["--ease-out", "cubic-bezier(0.22, 1, 0.36, 1)"],
  ["--ease-overshoot", "cubic-bezier(0.34, 1.56, 0.64, 1)"],
  ["--dur-fast", "160ms"],
  ["--dur-base", "260ms"],
  ["--dur-slow", "700ms"],
  ["--measure", "44rem"],
];

const DARK_TOKENS = [
  ["--paper", "#121210"],
  ["--paper-2", "#1a1a17"],
  ["--card", "#171714"],
  ["--ink", "#f1efe8"],
  ["--muted", "#a3a096"],
  ["--line", "#2e2d28"],
  [
    "--shadow-1",
    "0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.35)",
  ],
];

function tokenBlock(selector, tokens, indent) {
  const pad = " ".repeat(indent);
  const lines = tokens.map(([name, value]) => `${pad}  ${name}: ${value};`);
  return `${pad}${selector} {\n${lines.join("\n")}\n${pad}}`;
}

/**
 * Scoped design-token fallbacks for a selector (`:root` for standalone HTML,
 * the root class for embeds). Includes the dark-scheme overrides.
 */
export function tokenCss(selector) {
  const light = tokenBlock(selector, LIGHT_TOKENS, 0);
  const dark = tokenBlock(selector, DARK_TOKENS, 2);
  return `${light}\n\n@media (prefers-color-scheme: dark) {\n${dark}\n}`;
}

export function assertInlineScriptSafe(source) {
  if (/<\/script/i.test(source)) {
    throw new Error("Runtime source contains a forbidden </script sequence.");
  }
}

export function assertInlineStyleSafe(source) {
  if (/<\/style/i.test(source)) {
    throw new Error("Inline CSS contains a forbidden </style sequence.");
  }
}

const PAGE_CSS = `
/* Standalone page layout (offline, no external assets). */
*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  background: var(--paper);
  color: var(--ink);
}

body {
  margin: 0;
  padding: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: var(--text-base);
  line-height: var(--leading-base);
}

.kx-export {
  max-width: 56rem;
  margin: 0 auto;
  padding: var(--space-7) var(--space-5) var(--space-8);
}

.kx-export-header {
  margin: 0 0 var(--space-6);
}

.kx-export-title {
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: var(--leading-tight);
  letter-spacing: -0.01em;
}

.kx-export-description {
  max-width: var(--measure);
  margin: var(--space-3) 0 0;
  color: var(--muted);
  font-size: var(--text-base);
}

.kx-export-figures {
  display: block;
}

@media (max-width: 640px) {
  .kx-export {
    padding: var(--space-5) var(--space-4) var(--space-7);
  }

  .kx-export-title {
    font-size: var(--text-xl);
  }
}
`;

/**
 * Standalone offline HTML page: inline tokens, runtime CSS, page styles,
 * canonical figures, and the verbatim runtime script.
 */
export function renderHtml(document) {
  assertInlineScriptSafe(RUNTIME_SOURCE);
  assertInlineStyleSafe(RUNTIME_CSS);
  assertInlineStyleSafe(PAGE_CSS);

  const title = escapeHtml(document.title);
  const description = document.description;
  const metaDescription = description
    ? `\n<meta name="description" content="${escapeHtml(description)}">`
    : "";
  const visibleDescription = description
    ? `\n    <p class="kx-export-description">${escapeHtml(description)}</p>`
    : "";
  const figures = renderDocumentHtml(document);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>${metaDescription}
<style>
${tokenCss(":root")}

${RUNTIME_CSS}
${PAGE_CSS}
</style>
</head>
<body>
<main class="kx-export">
  <header class="kx-export-header">
    <h1 class="kx-export-title">${title}</h1>${visibleDescription}
  </header>
  <article class="kx-export-figures">
${figures}
  </article>
</main>
<script>
${RUNTIME_SOURCE}
</script>
</body>
</html>
`;
}
