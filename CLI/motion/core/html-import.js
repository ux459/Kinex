/* Kinex explanation motion: import existing data-kx HTML back to a document. */

import { parse } from "node-html-parser";
import {
  HTML_LIMIT,
  normalizeDocument,
  sortErrors,
  validateDocument,
} from "./model.js";

const PRIMITIVES = ["cause", "flow", "aggregate"];

function ownerContainer(node) {
  let current = node.parentNode;
  while (current) {
    if (
      typeof current.getAttribute === "function" &&
      current.getAttribute("data-kx") !== undefined
    ) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

function readAttribute(element, name) {
  const value = element.getAttribute(name);
  return value === undefined || value === null ? undefined : String(value);
}

function cleanText(value) {
  const raw = String(value ?? "");
  // Pretty-printed HTML introduces newlines/indentation; inline runs of spaces
  // inside a single text line are intentional and must survive a round-trip.
  if (/[\r\n]/.test(raw)) return raw.replace(/\s+/g, " ").trim();
  return raw.trim();
}

function splitList(raw) {
  return String(raw ?? "")
    .split(/[\s,]+/)
    .filter((part) => part.length > 0);
}

function importFigure(container, figureIndex, importErrors) {
  const basePath = `/figures/${figureIndex}`;
  const nested = container.querySelector("[data-kx]");
  if (nested) {
    importErrors.push({
      code: "E_NESTED_FIGURE",
      path: basePath,
      message: "Nested [data-kx] containers are not supported.",
    });
    return null;
  }

  const idIndex = new Map();
  const duplicates = [];
  for (const element of container.querySelectorAll("[id]")) {
    if (element === container) continue;
    if (ownerContainer(element) !== container) continue;
    const id = readAttribute(element, "id");
    if (id === undefined || id === "") continue;
    if (idIndex.has(id)) {
      duplicates.push(id);
      importErrors.push({
        code: "E_DUPLICATE_ID",
        path: `${basePath}/nodes/${idIndex.size}`,
        message: `Duplicate id "${id}" inside the figure.`,
      });
      continue;
    }
    idIndex.set(id, element);
  }

  const primitiveRaw = readAttribute(container, "data-kx");
  const primitive = primitiveRaw === undefined ? "" : primitiveRaw.trim();
  const figure = { primitive };

  const figureId = readAttribute(container, "id");
  if (figureId !== undefined) figure.id = figureId;

  const captionEl = container.querySelector("figcaption");
  if (captionEl) {
    const caption = cleanText(captionEl.textContent);
    if (caption) figure.caption = caption;
  }
  const durationRaw = readAttribute(container, "data-kx-duration");
  if (durationRaw !== undefined) {
    const trimmed = durationRaw.trim();
    figure.duration = trimmed === "" ? NaN : Number(trimmed);
  }

  let from = null;
  let to = null;
  let via = null;
  let inputs = null;
  let target = null;
  if (primitive === "cause" || primitive === "flow") {
    from = readAttribute(container, "data-kx-from");
    to = readAttribute(container, "data-kx-to");
    if (from !== undefined) figure.from = from;
    if (to !== undefined) figure.to = to;
    if (primitive === "flow") {
      const viaRaw = readAttribute(container, "data-kx-via");
      if (viaRaw !== undefined) {
        via = splitList(viaRaw);
        figure.via = via;
      }
    }
  } else if (primitive === "aggregate") {
    const inputsRaw = readAttribute(container, "data-kx-inputs");
    if (inputsRaw !== undefined) {
      inputs = splitList(inputsRaw);
      figure.inputs = inputs;
    }
    target = readAttribute(container, "data-kx-target");
    if (target !== undefined) figure.target = target;
  }

  const semanticOrder = [];
  if (primitive === "cause") {
    semanticOrder.push(from, to);
  } else if (primitive === "flow") {
    semanticOrder.push(from, ...(via || []), to);
  } else if (primitive === "aggregate") {
    semanticOrder.push(...(inputs || []), target);
  }
  const orderedIds = [];
  const seen = new Set();
  for (const id of semanticOrder) {
    if (typeof id !== "string" || id === "" || seen.has(id) || !idIndex.has(id)) {
      continue;
    }
    seen.add(id);
    orderedIds.push(id);
  }
  for (const id of idIndex.keys()) {
    if (seen.has(id)) continue;
    seen.add(id);
    orderedIds.push(id);
  }

  figure.nodes = orderedIds.map((id) => {
    const element = idIndex.get(id);
    const titleEl = element.querySelector(".kx-node-title");
    const title = cleanText(titleEl ? titleEl.textContent : element.textContent);
    const noteEl =
      element.querySelector(".kx-node-note") ||
      element.querySelector(".kx-node-meta");
    const note = noteEl ? cleanText(noteEl.textContent) : "";
    const node = { id, title };
    if (note) node.note = note;
    return node;
  });
  if (duplicates.length > 0) {
    // Duplicates are reported above; the document still keeps the first element.
  }
  return figure;
}

export function importMotionHtml(html, options = {}) {
  if (typeof html !== "string") {
    return {
      ok: false,
      document: null,
      errors: [
        {
          code: "E_TYPE",
          path: "/",
          message: "HTML input must be a string.",
        },
      ],
    };
  }
  if (html.length > HTML_LIMIT) {
    return {
      ok: false,
      document: null,
      errors: [
        {
          code: "E_LIMIT",
          path: "/",
          message: `HTML input must be at most ${HTML_LIMIT} characters.`,
        },
      ],
    };
  }

  let root;
  try {
    root = parse(html);
  } catch (error) {
    return {
      ok: false,
      document: null,
      errors: [
        {
          code: "E_INVALID_HTML",
          path: "/",
          message: `HTML could not be parsed: ${error.message}`,
        },
      ],
    };
  }

  const topLevel = Array.from(root.querySelectorAll("[data-kx]")).filter(
    (container) => ownerContainer(container) === null,
  );
  if (topLevel.length === 0) {
    return {
      ok: false,
      document: null,
      errors: [
        {
          code: "E_INVALID_HTML",
          path: "/",
          message: "No top-level [data-kx] figure was found.",
        },
      ],
    };
  }

  const importErrors = [];
  const figures = [];
  topLevel.forEach((container, index) => {
    const figure = importFigure(container, index, importErrors);
    if (figure) figures.push(figure);
  });

  let title = "";
  if (typeof options.title === "string") title = options.title.trim();
  if (!title) {
    const h1 = root.querySelector("h1");
    title = h1 ? cleanText(h1.textContent) : "";
  }
  if (!title) title = "Imported motion";

  const document = { schemaVersion: 1, title, figures };
  if (typeof options.description === "string" && options.description.trim()) {
    document.description = options.description.trim();
  }

  const validation = validateDocument(document);
  const combined = [...importErrors, ...validation.errors];
  const errors = sortErrors(
    combined.filter((error) => {
      if (
        error.code === "E_LIMIT" &&
        error.path === "/figures" &&
        figures.length === 0 &&
        importErrors.some((item) => item.code === "E_NESTED_FIGURE")
      ) {
        return false;
      }
      return true;
    }),
  );
  const ok = errors.length === 0;
  return {
    ok,
    document: ok ? normalizeDocument(document) : document,
    errors,
  };
}
