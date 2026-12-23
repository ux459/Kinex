/* Kinex explanation motion: canonical data-kx HTML rendering. */

import { figureLabel } from "./model.js";

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function nodeHtml(node, role) {
  const cls = `kx-node kx-node--${role}`;
  const note = node.note
    ? `<span class="kx-node-note">${escapeHtml(node.note)}</span>`
    : "";
  return `<div class="${cls}" id="${escapeHtml(node.id)}"><span class="kx-node-title">${escapeHtml(node.title)}</span>${note}</div>`;
}

function arrowHtml() {
  return '<span class="kx-node-arrow" aria-hidden="true">→</span>';
}

export function orderedNodes(figure) {
  const byId = new Map(figure.nodes.map((node) => [node.id, node]));
  let order;
  if (figure.primitive === "cause") {
    order = [figure.from, figure.to];
  } else if (figure.primitive === "flow") {
    order = [figure.from, ...(figure.via || []), figure.to];
  } else {
    order = [...figure.inputs, figure.target];
  }
  return order.map((id) => byId.get(id));
}

function stageHtml(figure) {
  const nodes = new Map(orderedNodes(figure).map((node) => [node.id, node]));
  if (figure.primitive === "aggregate") {
    const inputs = figure.inputs
      .map((id) => nodeHtml(nodes.get(id), "input"))
      .join("\n");
    return [
      '<div class="kx-motion-stage kx-motion-stage--aggregate">',
      '  <div class="kx-inputs">',
      ...inputs.split("\n").map((line) => `    ${line}`),
      "  </div>",
      `  ${arrowHtml()}`,
      `  ${nodeHtml(nodes.get(figure.target), "target")}`,
      "</div>",
    ].join("\n");
  }
  const parts = [];
  const roles = new Map();
  if (figure.primitive === "flow" && figure.via) {
    for (const id of figure.via) roles.set(id, "via");
  }
  parts.push(nodeHtml(nodes.get(figure.from), "source"));
  parts.push(arrowHtml());
  if (figure.primitive === "flow" && figure.via) {
    for (const id of figure.via) {
      parts.push(nodeHtml(nodes.get(id), roles.get(id)));
      parts.push(arrowHtml());
    }
  }
  parts.push(nodeHtml(nodes.get(figure.to), "target"));
  return [
    '<div class="kx-motion-stage">',
    ...parts.map((line) => `  ${line}`),
    "</div>",
  ].join("\n");
}

export function renderFigure(figure) {
  const attributes = [];
  if (figure.id) attributes.push(`id="${escapeHtml(figure.id)}"`);
  attributes.push(`class="kx-motion kx-motion--${figure.primitive}"`);
  attributes.push(`data-kx="${figure.primitive}"`);
  if (figure.primitive === "aggregate") {
    attributes.push(`data-kx-inputs="${escapeHtml(figure.inputs.join(","))}"`);
    attributes.push(`data-kx-target="${escapeHtml(figure.target)}"`);
  } else {
    attributes.push(`data-kx-from="${escapeHtml(figure.from)}"`);
    if (figure.primitive === "flow" && figure.via) {
      attributes.push(`data-kx-via="${escapeHtml(figure.via.join(","))}"`);
    }
    attributes.push(`data-kx-to="${escapeHtml(figure.to)}"`);
  }
  attributes.push(`data-kx-duration="${escapeHtml(String(figure.duration))}"`);
  if (!figure.caption) {
    attributes.push(`aria-label="${escapeHtml(figureLabel(figure))}"`);
  }
  const lines = [`<figure ${attributes.join(" ")}>`, stageHtml(figure)];
  if (figure.caption) {
    lines.push(`  <figcaption class="kx-caption">${escapeHtml(figure.caption)}</figcaption>`);
  }
  lines.push("</figure>");
  return lines.join("\n");
}

export function renderDocumentHtml(document) {
  return document.figures.map((figure) => renderFigure(figure)).join("\n");
}
