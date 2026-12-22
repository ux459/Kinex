/* Kinex explanation motion: self-contained embeddable HTML snippet. */

import { escapeHtml, renderDocumentHtml } from "../core/render.js";
import {
  runtimeSource,
  runtimeCss,
  tokenCss,
  assertInlineScriptSafe,
  assertInlineStyleSafe,
} from "./html.js";

const EMBED_CSS = `
/* Embed scoped layout: no body/html rules, tokens stay on the root class. */
.kinex-motion-embed {
  display: block;
  margin: var(--space-5) 0;
  padding: var(--space-5);
  background: var(--paper);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  font-family: var(--font-sans);
  font-size: var(--text-base);
  line-height: var(--leading-base);
  box-sizing: border-box;
}

.kinex-motion-embed *,
.kinex-motion-embed *::before,
.kinex-motion-embed *::after {
  box-sizing: border-box;
}

.kinex-motion-embed .kx-embed-title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: var(--leading-tight);
}

.kinex-motion-embed .kx-embed-description {
  margin: var(--space-2) 0 0;
  color: var(--muted);
  font-size: var(--text-sm);
}

.kinex-motion-embed .kx-motion {
  margin: var(--space-4) 0 0;
  padding: 2.35rem var(--space-4) var(--space-4);
  background: var(--paper-2);
}

.kinex-motion-embed .kx-motion:last-child {
  margin-bottom: 0;
}
`;

/**
 * Embeddable fragment: one scoped root div with inline scoped styles,
 * an article with the canonical figures, and the inline runtime script.
 */
export function renderEmbed(document) {
  assertInlineScriptSafe(runtimeSource);
  assertInlineStyleSafe(runtimeCss);
  assertInlineStyleSafe(EMBED_CSS);

  const title = escapeHtml(document.title);
  const description = document.description
    ? `\n<p class="kx-embed-description">${escapeHtml(document.description)}</p>`
    : "";
  const figures = renderDocumentHtml(document);

  return `<div class="kinex-motion-embed" data-kinex-motion-embed>
<style>
${tokenCss(".kinex-motion-embed")}

${runtimeCss}
${EMBED_CSS}
</style>
<article class="kx-embed-article">
<header class="kx-embed-header">
<h2 class="kx-embed-title">${title}</h2>${description}
</header>
${figures}
</article>
<script>
${runtimeSource}
</script>
</div>
`;
}
