/* Kinex explanation motion: fenced ```kx Markdown compilation. */

import {
  MARKDOWN_LIMIT,
  normalizeDocument,
  sortErrors,
  validateDocument,
} from "./model.js";
import { renderDocumentHtml } from "./render.js";

const OPEN = /^```kx\s*$/;
const CLOSE = /^```\s*$/;

function parseFences(markdown, eol) {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    if (!OPEN.test(lines[index])) {
      index += 1;
      continue;
    }
    const start = index;
    let end = start + 1;
    while (end < lines.length && !CLOSE.test(lines[end])) end += 1;
    if (end >= lines.length) {
      blocks.push({ start, end: null, lines, line: start + 1 });
      break;
    }
    blocks.push({
      start,
      end,
      lines,
      line: start + 1,
      content: lines.slice(start + 1, end).join(eol),
    });
    index = end + 1;
  }
  return { lines, blocks };
}

export function compileMarkdown(markdown) {
  if (typeof markdown !== "string") {
    return {
      ok: false,
      html: "",
      errors: [
        {
          code: "E_TYPE",
          path: "/",
          message: "Markdown input must be a string.",
        },
      ],
    };
  }
  if (markdown.length > MARKDOWN_LIMIT) {
    return {
      ok: false,
      html: markdown,
      errors: [
        {
          code: "E_LIMIT",
          path: "/",
          message: `Markdown input must be at most ${MARKDOWN_LIMIT} characters.`,
        },
      ],
    };
  }

  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const { lines, blocks } = parseFences(markdown, eol);
  if (blocks.length === 0) {
    return {
      ok: false,
      html: markdown,
      errors: [
        {
          code: "E_NO_KX_BLOCK",
          path: "/",
          message: "No ```kx fenced block was found.",
        },
      ],
    };
  }

  const errors = [];
  const replacements = new Map();
  blocks.forEach((block, blockIndex) => {
    const base = `/fences/${blockIndex}`;
    if (block.end === null) {
      errors.push({
        code: "E_INVALID_JSON",
        path: base,
        message: `Unterminated kx fence starting at line ${block.line}.`,
      });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(block.content);
    } catch (error) {
      errors.push({
        code: "E_INVALID_JSON",
        path: base,
        message: `Invalid JSON in kx fence at line ${block.line}: ${error.message}`,
      });
      return;
    }
    const validation = validateDocument(parsed);
    if (!validation.ok) {
      for (const error of validation.errors) {
        errors.push({
          code: error.code,
          path: `${base}${error.path}`,
          message: `kx fence at line ${block.line}: ${error.message}`,
        });
      }
      return;
    }
    replacements.set(block.start, {
      end: block.end,
      html: renderDocumentHtml(normalizeDocument(parsed)),
    });
  });

  if (errors.length > 0) {
    return { ok: false, html: markdown, errors: sortErrors(errors) };
  }

  const output = [];
  let index = 0;
  while (index < lines.length) {
    const replacement = replacements.get(index);
    if (replacement) {
      output.push("", ...replacement.html.split(/\r?\n/), "");
      index = replacement.end + 1;
      continue;
    }
    output.push(lines[index]);
    index += 1;
  }
  return { ok: true, html: output.join(eol), errors: [] };
}
