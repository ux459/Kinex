/* Kinex explanation motion: public Node API. */

import { normalizeDocument, validateDocument } from "./core/model.js";
import { renderDocumentHtml } from "./core/render.js";

export {
  DEFAULT_DURATION,
  HTML_LIMIT,
  ID_PATTERN,
  MARKDOWN_LIMIT,
  MAX_CAPTION,
  MAX_DESCRIPTION,
  MAX_FIGURES,
  MAX_INPUTS,
  MAX_NODES,
  MAX_NODE_NOTE,
  MAX_NODE_TITLE,
  MAX_TITLE,
  MAX_VIA,
  MIN_DURATION,
  MAX_DURATION,
  PRIMITIVES,
  SCHEMA_VERSION,
  figureLabel,
  normalizeDocument,
  primitiveLabel,
  validateDocument,
  validateSpec,
} from "./core/model.js";
export { compileMarkdown } from "./core/markdown.js";
export { importMotionHtml } from "./core/html-import.js";
export {
  escapeHtml,
  orderedNodes,
  renderDocumentHtml,
  renderFigure,
} from "./core/render.js";
export { exportMotion } from "./export/index.js";
export {
  createMcpHandler,
  evaluateFixtures,
  runMcpServer,
} from "./ai/adapter.js";

/**
 * Validate a document and render the canonical data-kx HTML fragment.
 * @returns {{ok: boolean, html: string, errors: Array<{code: string, path: string, message: string}>}}
 */
export function compile(input) {
  const validation = validateDocument(input);
  if (!validation.ok) {
    return { ok: false, html: "", errors: validation.errors };
  }
  return {
    ok: true,
    html: renderDocumentHtml(normalizeDocument(input)),
    errors: [],
  };
}
