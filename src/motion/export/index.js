/* Kinex explanation motion: offline export dispatcher. */

import { validateDocument, normalizeDocument } from "../core/model.js";
import { renderHtml } from "./html.js";
import { renderSvg } from "./svg.js";
import { renderEmbed } from "./embed.js";

const MIME_BY_FORMAT = {
  html: "text/html",
  svg: "image/svg+xml",
  embed: "text/html",
};

function unsupportedFormat() {
  return {
    ok: false,
    output: "",
    mime: "",
    errors: [
      {
        code: "E_UNSUPPORTED_FORMAT",
        path: "/format",
        message: 'format must be "html", "svg", or "embed".',
      },
    ],
  };
}

/**
 * Export a validated motion document as a deterministic offline artifact.
 * Never throws for arbitrary JSON input when validation fails.
 */
export function exportMotion(input, options) {
  const format =
    options !== null && typeof options === "object"
      ? options.format
      : undefined;
  if (
    typeof format !== "string" ||
    !Object.prototype.hasOwnProperty.call(MIME_BY_FORMAT, format)
  ) {
    return unsupportedFormat();
  }

  const validation = validateDocument(input);
  if (!validation.ok) {
    return { ok: false, output: "", mime: "", errors: validation.errors };
  }

  const document = normalizeDocument(input);
  let output;
  if (format === "html") output = renderHtml(document);
  else if (format === "svg") output = renderSvg(document);
  else output = renderEmbed(document);

  return { ok: true, output, mime: MIME_BY_FORMAT[format], errors: [] };
}
