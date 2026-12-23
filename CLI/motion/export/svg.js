/* Kinex explanation motion: standalone, JavaScript-free animated SVG export. */

import { orderedNodes, escapeHtml } from "../core/render.js";

const BASE_WIDTH = 760;
const PAD = 32;
const NODE_W = 168;
const NODE_GAP = 40;
const AGG_COL_GAP = 56;
const AGG_ROW_GAP = 16;
const FIGURE_GAP = 32;

const NODE_PAD_X = 14;
const NODE_PAD_Y = 12;
const NODE_TITLE_LINE = 20;
const NODE_NOTE_LINE = 16;
const CAPTION_LINE = 21;
const DOC_TITLE_LINE = 34;
const DESC_LINE = 23;

/* Escape XML text and attributes, and keep user text from producing a raw
 * `http://` sequence (the SVG namespace alone may appear literally). */
function escapeXml(value) {
  return escapeHtml(value).replace(/(https?):\/\//gi, "$1&#58;//");
}

function num(value) {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded === 0 ? 0 : rounded);
}

export function wrapText(text, maxChars) {
  const normalized = String(text).replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const limit = Math.max(4, Math.floor(maxChars));
  const lines = [];
  let current = "";
  const push = () => {
    if (current) {
      lines.push(current);
      current = "";
    }
  };
  for (let word of normalized.split(" ")) {
    while (word.length > limit) {
      push();
      lines.push(word.slice(0, limit));
      word = word.slice(limit);
    }
    if (!current) current = word;
    else if (current.length + 1 + word.length <= limit) current += " " + word;
    else {
      lines.push(current);
      current = word;
    }
  }
  push();
  return lines;
}

function flowNodeCount(figure) {
  return 2 + (figure.via ? figure.via.length : 0);
}

function documentWidth(document) {
  let width = BASE_WIDTH;
  for (const figure of document.figures) {
    if (figure.primitive === "flow") {
      const count = flowNodeCount(figure);
      width = Math.max(
        width,
        2 * PAD + count * NODE_W + (count - 1) * NODE_GAP,
      );
    }
  }
  return width;
}

function wrapNodeText(node, width) {
  const inner = Math.max(24, width - 2 * NODE_PAD_X);
  return {
    titleLines: wrapText(node.title, Math.floor(inner / 8.2)),
    noteLines: node.note
      ? wrapText(node.note, Math.floor(inner / 6.6))
      : [],
  };
}

function nodeHeight(wrapped) {
  return (
    NODE_PAD_Y * 2 +
    wrapped.titleLines.length * NODE_TITLE_LINE +
    (wrapped.noteLines.length
      ? 4 + wrapped.noteLines.length * NODE_NOTE_LINE
      : 0)
  );
}

function layoutHeader(document, width) {
  const inner = width - 2 * PAD;
  const titleLines = wrapText(document.title, Math.floor(inner / 14));
  const descriptionLines = document.description
    ? wrapText(document.description, Math.floor(inner / 8))
    : [];
  let cursor = PAD;
  const titleBaselines = titleLines.map(
    (_, index) => PAD + 26 + index * DOC_TITLE_LINE,
  );
  cursor += titleLines.length * DOC_TITLE_LINE;
  let descriptionTop = null;
  let descriptionBaselines = [];
  if (descriptionLines.length) {
    cursor += 10;
    descriptionTop = cursor;
    descriptionBaselines = descriptionLines.map(
      (_, index) => cursor + 15 + index * DESC_LINE,
    );
    cursor += descriptionLines.length * DESC_LINE;
  }
  cursor += 28;
  return {
    titleLines,
    titleBaselines,
    descriptionLines,
    descriptionTop,
    descriptionBaselines,
    cursor,
  };
}

function makeNode(node, role, x, y, w, h, wrapped) {
  return { node, role, x, y, w, h, wrapped };
}

function layoutFigure(figure, top, width) {
  const inner = width - 2 * PAD;
  const ordered = orderedNodes(figure);
  let rowHeight;
  let nodes;
  let edges;

  if (figure.primitive === "cause") {
    const cardWidth = Math.floor((inner - NODE_GAP) / 2);
    const wrapped = ordered.map((node) => wrapNodeText(node, cardWidth));
    const heights = wrapped.map(nodeHeight);
    rowHeight = Math.max(...heights);
    const xs = [PAD, PAD + cardWidth + NODE_GAP];
    nodes = ordered.map((node, index) =>
      makeNode(
        node,
        index === 0 ? "source" : "target",
        xs[index],
        top + (rowHeight - heights[index]) / 2,
        cardWidth,
        heights[index],
        wrapped[index],
      ),
    );
    const source = nodes[0];
    const target = nodes[1];
    const x1 = source.x + source.w;
    const y1 = source.y + source.h / 2;
    const x2 = target.x;
    const y2 = target.y + target.h / 2;
    edges = [
      {
        from: figure.from,
        to: figure.to,
        kind: "arrow",
        x1,
        y1,
        x2,
        y2,
        d: `M ${num(x1)} ${num(y1)} L ${num(x2)} ${num(y2)}`,
      },
    ];
  } else if (figure.primitive === "flow") {
    const count = ordered.length;
    const rowWidth = count * NODE_W + (count - 1) * NODE_GAP;
    const startX = PAD + Math.floor((inner - rowWidth) / 2);
    const wrapped = ordered.map((node) => wrapNodeText(node, NODE_W));
    const heights = wrapped.map(nodeHeight);
    rowHeight = Math.max(...heights);
    nodes = ordered.map((node, index) =>
      makeNode(
        node,
        index === 0 ? "source" : index === count - 1 ? "target" : "via",
        startX + index * (NODE_W + NODE_GAP),
        top + (rowHeight - heights[index]) / 2,
        NODE_W,
        heights[index],
        wrapped[index],
      ),
    );
    edges = [];
    for (let index = 0; index < nodes.length - 1; index += 1) {
      const source = nodes[index];
      const target = nodes[index + 1];
      const x1 = source.x + source.w;
      const y1 = source.y + source.h / 2;
      const x2 = target.x;
      const y2 = target.y + target.h / 2;
      edges.push({
        from: source.node.id,
        to: target.node.id,
        kind: "arrow",
        x1,
        y1,
        x2,
        y2,
        d: `M ${num(x1)} ${num(y1)} L ${num(x2)} ${num(y2)}`,
      });
    }
  } else {
    const inputNodes = ordered.slice(0, -1);
    const targetNode = ordered[ordered.length - 1];
    const columnWidth = Math.floor((inner - AGG_COL_GAP) / 2);
    const inputX = PAD;
    const targetX = PAD + columnWidth + AGG_COL_GAP;
    const inputWrapped = inputNodes.map((node) =>
      wrapNodeText(node, columnWidth),
    );
    const inputHeights = inputWrapped.map(nodeHeight);
    const targetWrapped = wrapNodeText(targetNode, columnWidth);
    const targetHeight = nodeHeight(targetWrapped);
    const stackHeight =
      inputHeights.reduce((total, value) => total + value, 0) +
      AGG_ROW_GAP * (inputNodes.length - 1);
    rowHeight = Math.max(stackHeight, targetHeight);
    nodes = [];
    let inputY = top + (rowHeight - stackHeight) / 2;
    for (let index = 0; index < inputNodes.length; index += 1) {
      nodes.push(
        makeNode(
          inputNodes[index],
          "input",
          inputX,
          inputY,
          columnWidth,
          inputHeights[index],
          inputWrapped[index],
        ),
      );
      inputY += inputHeights[index] + AGG_ROW_GAP;
    }
    const target = makeNode(
      targetNode,
      "target",
      targetX,
      top + (rowHeight - targetHeight) / 2,
      columnWidth,
      targetHeight,
      targetWrapped,
    );
    nodes.push(target);
    edges = nodes.slice(0, -1).map((input) => {
      const x1 = input.x + input.w;
      const y1 = input.y + input.h / 2;
      const x2 = target.x;
      const y2 = target.y + target.h / 2;
      const dx = x2 - x1;
      return {
        from: input.node.id,
        to: target.node.id,
        kind: "dot",
        x1,
        y1,
        x2,
        y2,
        d: `M ${num(x1)} ${num(y1)} C ${num(x1 + dx * 0.5)} ${num(y1)}, ${num(
          x2 - dx * 0.5,
        )} ${num(y2)}, ${num(x2)} ${num(y2)}`,
      };
    });
  }

  const captionLines = figure.caption
    ? wrapText(figure.caption, Math.floor(inner / 7.6))
    : [];
  const captionTop = top + rowHeight + 14;
  const captionBaselines = captionLines.map(
    (_, index) => captionTop + 15 + index * CAPTION_LINE,
  );
  const blockHeight =
    rowHeight +
    (captionLines.length
      ? 14 + captionLines.length * CAPTION_LINE
      : 0);

  return {
    figure,
    top,
    rowHeight,
    nodes,
    edges,
    captionLines,
    captionBaselines,
    blockHeight,
  };
}

function textMarkup(className, x, lines, baselines) {
  const xAttr = num(x);
  if (lines.length === 1) {
    return `<text class="${className}" x="${xAttr}" y="${num(
      baselines[0],
    )}">${escapeXml(lines[0])}</text>`;
  }
  const tspans = lines
    .map(
      (line, index) =>
        `      <tspan x="${xAttr}" y="${num(baselines[index])}">${escapeXml(
          line,
        )}</tspan>`,
    )
    .join("\n");
  return `<text class="${className}" x="${xAttr}" y="${num(
    baselines[0],
  )}">\n${tspans}\n    </text>`;
}

function indentLines(text, prefix) {
  return text
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function renderNode(card) {
  const { node, role, x, y, w, h, wrapped } = card;
  const lines = [];
  lines.push(
    `<g class="kx-node kx-node--${role}" id="${escapeXml(
      node.id,
    )}" data-kx-node="${escapeXml(node.id)}">`,
  );
  lines.push(
    `  <rect class="kx-node-box" x="${num(x)}" y="${num(y)}" width="${num(
      w,
    )}" height="${num(h)}" rx="10"/>`,
  );
  const textX = x + NODE_PAD_X;
  const titleBaselines = wrapped.titleLines.map(
    (_, index) => y + NODE_PAD_Y + 15 + index * NODE_TITLE_LINE,
  );
  lines.push(
    indentLines(
      textMarkup("kx-node-title", textX, wrapped.titleLines, titleBaselines),
      "  ",
    ),
  );
  if (wrapped.noteLines.length) {
    const noteTop =
      y +
      NODE_PAD_Y +
      wrapped.titleLines.length * NODE_TITLE_LINE +
      4;
    const noteBaselines = wrapped.noteLines.map(
      (_, index) => noteTop + 12 + index * NODE_NOTE_LINE,
    );
    lines.push(
      indentLines(
        textMarkup("kx-node-note", textX, wrapped.noteLines, noteBaselines),
        "  ",
      ),
    );
  }
  lines.push("</g>");
  return lines.join("\n");
}

function arrowPoints(edge) {
  const dx = edge.x2 - edge.x1;
  const dy = edge.y2 - edge.y1;
  const length = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const tipX = edge.x2 - 3 * ux;
  const tipY = edge.y2 - 3 * uy;
  const baseX = tipX - 9 * ux;
  const baseY = tipY - 9 * uy;
  const px = -uy;
  const py = ux;
  const half = 4.5;
  return [
    `${num(tipX)},${num(tipY)}`,
    `${num(baseX + px * half)},${num(baseY + py * half)}`,
    `${num(baseX - px * half)},${num(baseY - py * half)}`,
  ].join(" ");
}

function renderFigure(layout) {
  const { figure, nodes, edges } = layout;
  const attributes = [
    `class="kx-figure kx-figure--${figure.primitive}"`,
    `data-kx-primitive="${figure.primitive}"`,
    `style="--kx-duration:${num(figure.duration)}ms"`,
  ];
  if (figure.id) {
    attributes.splice(1, 0, `id="${escapeXml(figure.id)}"`);
  }
  const lines = [`<g ${attributes.join(" ")}>`];

  lines.push('  <g class="kx-edges">');
  for (const edge of edges) {
    lines.push(
      `    <path class="kx-edge" pathLength="1" d="${edge.d}" data-kx-from="${escapeXml(
        edge.from,
      )}" data-kx-to="${escapeXml(edge.to)}"/>`,
    );
  }
  for (const edge of edges) {
    if (edge.kind === "arrow") {
      lines.push(
        `    <polygon class="kx-edge-arrow" points="${arrowPoints(edge)}"/>`,
      );
    } else {
      lines.push(
        `    <circle class="kx-edge-dot" cx="${num(
          edge.x2 - 5,
        )}" cy="${num(edge.y2)}" r="3.5"/>`,
      );
    }
  }
  lines.push("  </g>");

  for (const card of nodes) {
    lines.push(indentLines(renderNode(card), "  "));
  }

  for (const edge of edges) {
    lines.push(
      `  <circle class="kx-packet" cx="0" cy="0" r="4">`,
      `    <animateMotion path="${edge.d}" dur="${num(
        figure.duration,
      )}ms" begin="0s" repeatCount="indefinite" rotate="auto"/>`,
      "  </circle>",
    );
  }

  if (layout.captionLines.length) {
    lines.push(
      indentLines(
        textMarkup(
          "kx-caption",
          PAD,
          layout.captionLines,
          layout.captionBaselines,
        ),
        "  ",
      ),
    );
  }

  lines.push("</g>");
  return lines.join("\n");
}

function svgCss() {
  const tokens = `svg {
  color-scheme: light dark;
  --paper: #fbfaf7;
  --paper-2: #f3f1ea;
  --card: #ffffff;
  --ink: #171614;
  --muted: #6c6a64;
  --line: #dad6cc;
  --accent: #ff3b1f;
  --accent-ink: #ffffff;
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  font-family: var(--font-sans);
}

@media (prefers-color-scheme: dark) {
  svg {
    --paper: #121210;
    --paper-2: #1a1a17;
    --card: #171714;
    --ink: #f1efe8;
    --muted: #a3a096;
    --line: #2e2d28;
  }
}

.kx-bg {
  fill: var(--paper);
}

.kx-doc-title {
  fill: var(--ink);
  font-family: var(--font-sans);
  font-size: 26px;
  font-weight: 700;
}

.kx-doc-description {
  fill: var(--muted);
  font-family: var(--font-sans);
  font-size: 15px;
}

.kx-caption {
  fill: var(--muted);
  font-family: var(--font-sans);
  font-size: 14px;
}

.kx-node-box {
  fill: var(--card);
  stroke: var(--line);
  stroke-width: 1;
}

.kx-node--source .kx-node-box {
  stroke: var(--accent);
  stroke-width: 1.5;
}

.kx-node--target .kx-node-box {
  stroke: var(--accent);
  stroke-width: 1.5;
}

.kx-node--via .kx-node-box {
  stroke-dasharray: 5 4;
}

.kx-node-title {
  fill: var(--ink);
  font-family: var(--font-sans);
  font-size: 15px;
  font-weight: 650;
}

.kx-node-note {
  fill: var(--muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.kx-edge {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: kx-draw var(--kx-duration, 1200ms) cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.kx-edge-arrow,
.kx-edge-dot {
  fill: var(--accent);
}

.kx-packet {
  fill: var(--accent);
}

@keyframes kx-draw {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .kx-edge {
    animation: none;
    stroke-dasharray: none;
    stroke-dashoffset: 0;
  }

  .kx-packet {
    display: none;
  }
}`;
  return tokens;
}

/**
 * Standalone animated SVG: deterministic layout from the model only,
 * declarative SMIL motion, CSS draw animation, reduced-motion fallback.
 */
export function renderSvg(document) {
  const width = documentWidth(document);
  const header = layoutHeader(document, width);
  let cursor = header.cursor;
  const layouts = [];
  for (let index = 0; index < document.figures.length; index += 1) {
    const layout = layoutFigure(document.figures[index], cursor, width);
    layouts.push(layout);
    cursor = layout.top + layout.blockHeight;
    if (index < document.figures.length - 1) cursor += FIGURE_GAP;
  }
  const height = Math.ceil(cursor + PAD);

  const descText =
    document.description ||
    document.figures
      .map((figure) => figure.caption)
      .filter((caption) => typeof caption === "string" && caption.length > 0)
      .join(" ") ||
    document.title;

  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="kx-title kx-desc">`,
  );
  lines.push(`<title id="kx-title">${escapeXml(document.title)}</title>`);
  lines.push(`<desc id="kx-desc">${escapeXml(descText)}</desc>`);
  lines.push("<style>");
  lines.push(svgCss());
  lines.push("</style>");
  lines.push(
    `<rect class="kx-bg" x="0" y="0" width="${width}" height="${height}"/>`,
  );

  lines.push('<g class="kx-doc-header">');
  if (header.titleLines.length) {
    lines.push(
      indentLines(
        textMarkup(
          "kx-doc-title",
          PAD,
          header.titleLines,
          header.titleBaselines,
        ),
        "  ",
      ),
    );
  }
  if (header.descriptionLines.length) {
    lines.push(
      indentLines(
        textMarkup(
          "kx-doc-description",
          PAD,
          header.descriptionLines,
          header.descriptionBaselines,
        ),
        "  ",
      ),
    );
  }
  lines.push("</g>");

  for (const layout of layouts) {
    lines.push(renderFigure(layout));
  }

  lines.push("</svg>");
  return lines.join("\n") + "\n";
}
