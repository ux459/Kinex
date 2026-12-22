import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

import { exportMotion } from "../src/motion/export/index.js";
import {
  validateDocument,
  normalizeDocument,
} from "../src/motion/core/model.js";
import { renderDocumentHtml, escapeHtml } from "../src/motion/core/render.js";
import { tokenCss } from "../src/motion/export/html.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtimeCssSource = fs.readFileSync(
  path.join(root, "src/runtime/explain-motion.css"),
  "utf8",
);
const runtimeJsSource = fs.readFileSync(
  path.join(root, "src/runtime/kinex.js"),
  "utf8",
);

const FORMAT_MIME = {
  html: "text/html",
  svg: "image/svg+xml",
  embed: "text/html",
};

function loadSpec(name) {
  return JSON.parse(
    fs.readFileSync(
      path.join(root, "examples", "explanation-layer", "specs", name),
      "utf8",
    ),
  );
}

const demoSpecs = [
  ["cached-read.json", loadSpec("cached-read.json")],
  ["retry-storm.json", loadSpec("retry-storm.json")],
  ["signups-week-32.json", loadSpec("signups-week-32.json")],
];

const hostileSpec = {
  schemaVersion: 1,
  title: 'A <script>alert("x")</script> & \'quoted\' title',
  description:
    'Description <b>with markup</b>, "quotes", and http://example.com/path?x=1&y=2.',
  figures: [
    {
      primitive: "cause",
      id: "hostile-figure",
      duration: 250,
      from: "a",
      to: "b",
      caption:
        'Caption <img src=x onerror="alert(1)"> & <script>bad()</script>',
      nodes: [
        { id: "a", title: 'Node <A> & "quoted"', note: "note <x> & 'y'" },
        { id: "b", title: "Node B" },
      ],
    },
  ],
};

const minimalSpec = {
  title: "Minimal Flow",
  figures: [
    {
      primitive: "flow",
      nodes: [
        { id: "a", title: "Alpha" },
        { id: "b", title: "Beta" },
      ],
      from: "a",
      to: "b",
    },
  ],
};

const combinedSpec = {
  schemaVersion: 1,
  title: "Combined Walkthrough",
  description: "Three primitives in one offline document.",
  figures: [
    loadSpec("retry-storm.json").figures[0],
    loadSpec("cached-read.json").figures[0],
    loadSpec("signups-week-32.json").figures[0],
  ],
};

function tenNodeFlowSpec() {
  const nodes = [];
  for (let index = 0; index < 10; index += 1) {
    nodes.push({
      id: `n${index}`,
      title: `Stage ${index}`,
      ...(index % 3 === 0 ? { note: `step ${index}` } : {}),
    });
  }
  return {
    schemaVersion: 1,
    title: "Ten Hop Flow",
    description: "A horizontal flow with ten nodes.",
    figures: [
      {
        primitive: "flow",
        id: "ten-hop",
        duration: 900,
        from: "n0",
        to: "n9",
        via: ["n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8"],
        nodes,
        caption: "Ten stages laid out left to right without JavaScript.",
      },
    ],
  };
}

function normalizeWhitespace(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function decodeXmlEntities(value) {
  return String(value)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#58;/g, ":")
    .replace(/&amp;/g, "&");
}

function collectSvgText(svg) {
  const parts = [];
  const textPattern = /<text\b[^>]*>([\s\S]*?)<\/text>/g;
  let match;
  while ((match = textPattern.exec(svg))) {
    const inner = match[1].replace(/<[^>]+>/g, " ");
    parts.push(decodeXmlEntities(inner));
  }
  return normalizeWhitespace(parts.join(" "));
}

function expectedEdges(figure) {
  if (figure.primitive === "cause") return [[figure.from, figure.to]];
  if (figure.primitive === "flow") {
    const chain = [figure.from, ...(figure.via || []), figure.to];
    return chain.slice(1).map((id, index) => [chain[index], id]);
  }
  return figure.inputs.map((id) => [id, figure.target]);
}

function extractSvgEdgePairs(svg) {
  const pairs = [];
  const pathPattern = /<path\b[^>]*\bclass="kx-edge"[^>]*>/g;
  let match;
  while ((match = pathPattern.exec(svg))) {
    const tag = match[0];
    const from = tag.match(/\bdata-kx-from="([^"]*)"/);
    const to = tag.match(/\bdata-kx-to="([^"]*)"/);
    assert.ok(from && to, `edge path is missing reference attributes: ${tag}`);
    pairs.push([
      decodeXmlEntities(from[1]),
      decodeXmlEntities(to[1]),
    ]);
  }
  return pairs;
}

function extractSvgNodeIds(svg) {
  const ids = [];
  const nodePattern = /<g\b[^>]*\bclass="kx-node [^"]*"[^>]*\bid="([^"]*)"/g;
  let match;
  while ((match = nodePattern.exec(svg))) ids.push(match[1]);
  return ids;
}

function assertOfflineHtml(output, label) {
  const stripped = output.split("http://www.w3.org/2000/svg").join("");
  const lower = stripped.toLowerCase();
  assert.ok(!lower.includes("http://"), `${label} contains an http URL`);
  assert.ok(!lower.includes("https://"), `${label} contains an https URL`);
  for (const needle of [
    "<link",
    "<img",
    "<iframe",
    "<object",
    "<embed",
    "<video",
    "<audio",
    "<source",
    "@import",
    "@font-face",
    "url(",
    "src=",
    "href=",
    "srcset=",
  ]) {
    assert.ok(
      !lower.includes(needle),
      `${label} contains external reference token ${needle}`,
    );
  }
}

function assertOfflineSvg(svg) {
  assert.equal(
    (svg.match(/http:\/\//g) || []).length,
    1,
    "SVG should contain only the xmlns namespace http URL",
  );
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
  const withoutNamespace = svg.replace(
    'xmlns="http://www.w3.org/2000/svg"',
    "",
  );
  assert.ok(!/https?:\/\//i.test(withoutNamespace), "SVG contains an http URL");
  assert.ok(!/<script\b/i.test(svg), "SVG must not contain a script tag");
  for (const tag of svg.match(/<[a-zA-Z][^>]*>/g) || []) {
    assert.ok(
      !/\son[a-z]+\s*=/i.test(tag),
      `SVG tag must not contain event attributes: ${tag}`,
    );
  }
  for (const needle of [
    "href=",
    "xlink:",
    "url(",
    "@import",
    "@font-face",
    "<foreignObject",
    "<image",
  ]) {
    assert.ok(
      !svg.toLowerCase().includes(needle.toLowerCase()),
      `SVG contains external reference token ${needle}`,
    );
  }
}

function assertSvgSemantics(svg, document) {
  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  const rootMatch = svg.match(
    /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (\d+) (\d+)" width="(\d+)" height="(\d+)" role="img" aria-labelledby="kx-title kx-desc">/,
  );
  assert.ok(rootMatch, "SVG root element/attributes do not match the contract");
  const [viewWidth, viewHeight, width, height] = rootMatch
    .slice(1)
    .map(Number);
  assert.equal(viewWidth, width);
  assert.equal(viewHeight, height);
  assert.ok(width >= 760, "SVG width should be at least the 760 base");
  assert.ok(height > 0, "SVG height should be positive");

  const titleMatch = svg.match(/<title id="kx-title">([\s\S]*?)<\/title>/);
  assert.ok(titleMatch, "SVG is missing a title element");
  assert.equal(decodeXmlEntities(titleMatch[1]), document.title);

  const descMatch = svg.match(/<desc id="kx-desc">([\s\S]*?)<\/desc>/);
  assert.ok(descMatch, "SVG is missing a desc element");
  const expectedDesc =
    document.description ||
    document.figures
      .map((figure) => figure.caption)
      .filter(Boolean)
      .join(" ") ||
    document.title;
  assert.equal(decodeXmlEntities(descMatch[1]), expectedDesc);

  assert.ok(svg.includes("@keyframes kx-draw"));
  assert.ok(svg.includes("prefers-reduced-motion: reduce"));
  assert.ok(svg.includes("stroke-dasharray"));
  assert.ok(svg.includes(".kx-packet"));
  assert.ok(svg.includes("display: none"));
  assert.ok(svg.includes("<animateMotion"));

  const visibleText = collectSvgText(svg);
  assert.ok(
    visibleText.includes(normalizeWhitespace(document.title)),
    "visible document title missing from SVG text",
  );
  if (document.description) {
    assert.ok(
      visibleText.includes(normalizeWhitespace(document.description)),
      "visible document description missing from SVG text",
    );
  }

  const expectedNodeIds = [];
  const expectedEdgePairs = [];
  for (const figure of document.figures) {
    for (const node of figure.nodes) {
      expectedNodeIds.push(node.id);
      assert.ok(
        svg.includes(`id="${node.id}"`),
        `SVG is missing node id ${node.id}`,
      );
      assert.ok(
        visibleText.includes(normalizeWhitespace(node.title)),
        `SVG is missing node title ${node.id}`,
      );
      if (node.note) {
        assert.ok(
          visibleText.includes(normalizeWhitespace(node.note)),
          `SVG is missing node note ${node.id}`,
        );
      }
    }
    if (figure.caption) {
      assert.ok(
        visibleText.includes(normalizeWhitespace(figure.caption)),
        `SVG is missing caption for figure ${figure.primitive}`,
      );
    }
    expectedEdgePairs.push(...expectedEdges(figure));
  }

  assert.deepEqual(
    extractSvgNodeIds(svg).sort(),
    expectedNodeIds.slice().sort(),
    "SVG node groups should match the model node ids",
  );
  assert.deepEqual(
    extractSvgEdgePairs(svg),
    expectedEdgePairs,
    "SVG edges should match the model references",
  );

  const edgeCount = expectedEdgePairs.length;
  assert.equal(
    (svg.match(/<path\b[^>]*\bclass="kx-edge"[^>]*\bpathLength="1"/g) || [])
      .length,
    edgeCount,
    "every SVG edge should declare pathLength=1",
  );
  assert.equal(
    (svg.match(/class="kx-packet"/g) || []).length,
    edgeCount,
    "every SVG edge should have a moving packet",
  );
  assert.equal(
    (svg.match(/<animateMotion /g) || []).length,
    edgeCount,
    "every packet should use declarative animateMotion",
  );
  assert.ok(svg.includes('role="img"'));
  assert.ok(svg.includes('aria-labelledby="kx-title kx-desc"'));
}

test("demo specs validate and export deterministically in all formats", () => {
  for (const [name, spec] of demoSpecs) {
    assert.equal(validateDocument(spec).ok, true, `${name} should validate`);
    const normalized = normalizeDocument(spec);
    for (const format of ["html", "svg", "embed"]) {
      const first = exportMotion(spec, { format });
      const second = exportMotion(spec, { format });
      assert.equal(first.ok, true, `${name} ${format} should export`);
      assert.deepEqual(first.errors, []);
      assert.equal(first.mime, FORMAT_MIME[format]);
      assert.equal(typeof first.output, "string");
      assert.ok(first.output.length > 0);
      assert.equal(
        first.output,
        second.output,
        `${name} ${format} output should be byte-identical on repeat`,
      );
      const fromNormalized = exportMotion(normalized, { format });
      assert.equal(
        fromNormalized.output,
        first.output,
        `${name} ${format} should be identical for normalized input`,
      );
    }
  }
});

test("unsupported and missing formats return E_UNSUPPORTED_FORMAT", () => {
  const spec = demoSpecs[1][1];
  for (const options of [
    undefined,
    null,
    {},
    { format: "pdf" },
    { format: "constructor" },
    { format: "__proto__" },
    { format: 42 },
  ]) {
    const result = exportMotion(spec, options);
    assert.equal(result.ok, false);
    assert.equal(result.output, "");
    assert.equal(result.mime, "");
    assert.deepEqual(result.errors, [
      {
        code: "E_UNSUPPORTED_FORMAT",
        path: "/format",
        message: 'format must be "html", "svg", or "embed".',
      },
    ]);
  }
});

test("invalid documents propagate validation errors with empty output", () => {
  const invalidSpecs = [
    {
      schemaVersion: 2,
      title: "Wrong version",
      figures: [
        {
          primitive: "cause",
          from: "a",
          to: "b",
          nodes: [
            { id: "a", title: "A" },
            { id: "b", title: "B" },
          ],
        },
      ],
    },
    {
      title: "Dangling reference",
      figures: [
        {
          primitive: "cause",
          from: "a",
          to: "missing",
          nodes: [
            { id: "a", title: "A" },
            { id: "b", title: "B" },
          ],
        },
      ],
    },
    {
      title: "Unknown primitive",
      figures: [
        {
          primitive: "spiral",
          nodes: [
            { id: "a", title: "A" },
            { id: "b", title: "B" },
          ],
        },
      ],
    },
    null,
    "not a document",
    [],
  ];
  for (const spec of invalidSpecs) {
    const baseline = validateDocument(spec);
    assert.equal(baseline.ok, false);
    for (const format of ["html", "svg", "embed"]) {
      const result = exportMotion(spec, { format });
      assert.equal(result.ok, false);
      assert.equal(result.output, "");
      assert.equal(result.mime, "");
      assert.deepEqual(result.errors, baseline.errors);
      assert.ok(result.errors.length > 0);
    }
  }
});

test("html export is a standalone offline page with inline assets", () => {
  const spec = demoSpecs[1][1];
  const result = exportMotion(spec, { format: "html" });
  assert.equal(result.ok, true);
  const html = result.output;
  const document = normalizeDocument(spec);

  assert.ok(html.startsWith("<!doctype html>\n<html lang=\"en\">"));
  assert.ok(html.includes('<meta charset="utf-8">'));
  assert.ok(html.includes('<meta name="viewport"'));
  assert.ok(html.includes(`<title>${escapeHtml(document.title)}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${escapeHtml(document.description)}">`));
  assert.ok(html.includes(`<h1 class="kx-export-title">${escapeHtml(document.title)}</h1>`));
  assert.ok(html.includes(`<p class="kx-export-description">${escapeHtml(document.description)}</p>`));
  assert.ok(html.includes(renderDocumentHtml(document)));
  assert.ok(html.includes(tokenCss(":root")));
  assert.ok(html.includes(runtimeCssSource));
  assert.ok(html.includes(runtimeJsSource));
  assert.equal((html.match(/<style\b/g) || []).length, 1);
  assert.equal((html.match(/<script\b/g) || []).length, 1);
  assert.equal((html.match(/<\/script>/g) || []).length, 1);
  assert.equal((html.match(/<\/style>/g) || []).length, 1);
  assertOfflineHtml(html, "html export");

  // Without JS the node text and captions are already visible markup.
  for (const figure of document.figures) {
    for (const node of figure.nodes) {
      assert.ok(html.includes(escapeHtml(node.title)));
      if (node.note) assert.ok(html.includes(escapeHtml(node.note)));
    }
    assert.ok(html.includes(escapeHtml(figure.caption)));
  }
});

test("embed export is a scoped fragment with inline assets", () => {
  const spec = demoSpecs[2][1];
  const result = exportMotion(spec, { format: "embed" });
  assert.equal(result.ok, true);
  const embed = result.output;
  const document = normalizeDocument(spec);

  assert.ok(
    embed.startsWith(
      '<div class="kinex-motion-embed" data-kinex-motion-embed>\n',
    ),
  );
  assert.ok(!/<!doctype/i.test(embed));
  assert.ok(!/<html\b/i.test(embed));
  assert.ok(!/<head\b/i.test(embed));
  assert.ok(!/<body\b/i.test(embed));
  assert.ok(!embed.includes(":root"));
  assert.ok(embed.includes(tokenCss(".kinex-motion-embed")));
  assert.ok(embed.includes(runtimeCssSource));
  assert.ok(embed.includes(runtimeJsSource));
  assert.ok(embed.includes(`<h2 class="kx-embed-title">${escapeHtml(document.title)}</h2>`));
  assert.ok(embed.includes(`<p class="kx-embed-description">${escapeHtml(document.description)}</p>`));
  assert.ok(embed.includes(renderDocumentHtml(document)));
  assert.ok(embed.includes("<article"));
  assert.ok(embed.includes(".kinex-motion-embed .kx-motion"));
  assert.equal((embed.match(/<style\b/g) || []).length, 1);
  assert.equal((embed.match(/<script\b/g) || []).length, 1);
  assert.equal((embed.match(/<\/script>/g) || []).length, 1);
  assert.equal((embed.match(/<\/style>/g) || []).length, 1);
  assertOfflineHtml(embed, "embed export");

  for (const figure of document.figures) {
    for (const node of figure.nodes) {
      assert.ok(embed.includes(escapeHtml(node.title)));
      if (node.note) assert.ok(embed.includes(escapeHtml(node.note)));
    }
    assert.ok(embed.includes(escapeHtml(figure.caption)));
  }
});

test("hostile text is escaped in html, embed, and svg", () => {
  assert.equal(validateDocument(hostileSpec).ok, true);

  for (const format of ["html", "embed"]) {
    const { ok, output } = exportMotion(hostileSpec, { format });
    assert.equal(ok, true);
    assert.equal(
      output.includes(escapeHtml(hostileSpec.title)),
      true,
      `${format} should show escaped title`,
    );
    assert.equal(
      output.includes(`<title>${escapeHtml(hostileSpec.title)}</title>`) ||
        output.includes(`<h2 class="kx-embed-title">${escapeHtml(hostileSpec.title)}</h2>`),
      true,
    );
    assert.equal(output.includes(hostileSpec.title), false);
    assert.equal(output.includes(escapeHtml(hostileSpec.description)), true);
    assert.equal(output.includes(hostileSpec.description), false);
    assert.equal(
      output.includes(escapeHtml(hostileSpec.figures[0].caption)),
      true,
    );
    assert.equal(output.includes(hostileSpec.figures[0].caption), false);
    assert.equal(output.includes(escapeHtml(hostileSpec.figures[0].nodes[0].title)), true);
    assert.equal(output.includes(escapeHtml(hostileSpec.figures[0].nodes[0].note)), true);
    assert.equal(output.includes("<img src=x"), false);
    assert.equal(output.includes("<b>with markup</b>"), false);
    assert.equal(output.includes("<script>alert"), false);
    assert.equal(output.includes("onerror=\"alert(1)\""), false);
  }

  const svgResult = exportMotion(hostileSpec, { format: "svg" });
  assert.equal(svgResult.ok, true);
  const svg = svgResult.output;
  assertOfflineSvg(svg);
  assertSvgSemantics(svg, normalizeDocument(hostileSpec));
  assert.equal(svg.includes("<script"), false);
  assert.equal(svg.includes("<img"), false);
  assert.equal(svg.includes("<b>"), false);
  assert.equal(svg.includes("http://example.com"), false);
  assert.equal(svg.includes("http&#58;//example.com"), true);
  assert.equal(svg.includes(escapeHtml(hostileSpec.figures[0].caption)), true);
  assert.equal(svg.includes(escapeHtml(hostileSpec.figures[0].nodes[0].title)), true);
});

test("svg export is offline, script-free, animated, and semantically faithful", () => {
  for (const [name, spec] of demoSpecs) {
    const result = exportMotion(spec, { format: "svg" });
    assert.equal(result.ok, true, `${name} svg should export`);
    assert.equal(result.mime, "image/svg+xml");
    const svg = result.output;
    assertOfflineSvg(svg);
    assertSvgSemantics(svg, normalizeDocument(spec));
    assert.ok(svg.includes("<animateMotion"));
    assert.ok(svg.includes('pathLength="1"'));
  }

  const flowSvg = exportMotion(demoSpecs[0][1], { format: "svg" }).output;
  const flowWidth = Number(flowSvg.match(/viewBox="0 0 (\d+) /)[1]);
  assert.ok(flowWidth >= 64 + 4 * 168 + 3 * 40);
  assert.equal(flowWidth, 856);
});

test("minimal documents without description or caption export cleanly", () => {
  assert.equal(validateDocument(minimalSpec).ok, true);
  const document = normalizeDocument(minimalSpec);

  const html = exportMotion(minimalSpec, { format: "html" });
  assert.equal(html.ok, true);
  assert.ok(!html.output.includes('<meta name="description"'));
  assert.ok(!html.output.includes('<p class="kx-export-description">'));
  assert.ok(html.output.includes(renderDocumentHtml(document)));
  assert.ok(html.output.includes('aria-label="Flow explanation: Alpha → Beta"'));
  assertOfflineHtml(html.output, "minimal html");

  const embed = exportMotion(minimalSpec, { format: "embed" });
  assert.equal(embed.ok, true);
  assert.ok(!embed.output.includes('<p class="kx-embed-description">'));
  assert.ok(embed.output.includes(renderDocumentHtml(document)));
  assertOfflineHtml(embed.output, "minimal embed");

  const svg = exportMotion(minimalSpec, { format: "svg" });
  assert.equal(svg.ok, true);
  assertOfflineSvg(svg.output);
  assertSvgSemantics(svg.output, document);
  const desc = svg.output.match(/<desc id="kx-desc">([\s\S]*?)<\/desc>/)[1];
  assert.equal(decodeXmlEntities(desc), minimalSpec.title);
});

test("svg supports multi-figure documents and ten-node flows", () => {
  assert.equal(validateDocument(combinedSpec).ok, true);
  const combined = exportMotion(combinedSpec, { format: "svg" });
  assert.equal(combined.ok, true);
  assertOfflineSvg(combined.output);
  assertSvgSemantics(combined.output, normalizeDocument(combinedSpec));
  assert.equal(
    (combined.output.match(/class="kx-figure /g) || []).length,
    combinedSpec.figures.length,
  );

  const tenNode = tenNodeFlowSpec();
  assert.equal(validateDocument(tenNode).ok, true);
  const result = exportMotion(tenNode, { format: "svg" });
  assert.equal(result.ok, true);
  const svg = result.output;
  assertOfflineSvg(svg);
  assertSvgSemantics(svg, normalizeDocument(tenNode));

  const rootMatch = svg.match(
    /viewBox="0 0 (\d+) (\d+)" width="(\d+)" height="(\d+)"/,
  );
  assert.ok(rootMatch);
  const [viewWidth, , width] = rootMatch.slice(1).map(Number);
  const minimumWidth = 64 + 10 * 168 + 9 * 40;
  assert.equal(minimumWidth, 2104);
  assert.ok(viewWidth >= minimumWidth, "ten-node flow should widen the SVG");
  assert.equal(viewWidth, width);
  assert.equal((svg.match(/class="kx-edge"/g) || []).length, 9);
  assert.equal((svg.match(/<animateMotion /g) || []).length, 9);
  for (let index = 0; index < 10; index += 1) {
    assert.ok(svg.includes(`id="n${index}"`));
  }
});

function createWindow() {
  return new Window({
    url: "https://example.test/exports/",
    settings: {
      disableJavaScriptFileLoading: true,
      disableCSSFileLoading: true,
      enableFileSystemHttpRequests: false,
    },
  });
}

function makeRect(left, top, width, height) {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return this;
    },
  };
}

async function waitForState(element, state, timeout = 2000) {
  const started = Date.now();
  while (element.getAttribute("data-kx-state") !== state) {
    if (Date.now() - started > timeout) {
      throw new Error(
        `timed out waiting for data-kx-state="${state}" (current "${element.getAttribute(
          "data-kx-state",
        )}")`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function mockMotionGeometry(window) {
  const rects = {
    "#retry-storm": makeRect(0, 0, 620, 220),
    "#slow": makeRect(24, 60, 280, 70),
    "#outage": makeRect(360, 60, 280, 70),
  };
  for (const [selector, rect] of Object.entries(rects)) {
    const element = window.document.querySelector(selector);
    if (element) element.getBoundingClientRect = () => rect;
  }
}

function extractInlineScript(output) {
  const match = output.match(/<script>\n([\s\S]*?)\n<\/script>/);
  assert.ok(match, "inline runtime script should be present");
  return match[1];
}

function extractBodyFragment(html) {
  const match = html.match(/<body>\n([\s\S]*)\n<\/body>/);
  assert.ok(match, "standalone HTML should have a body");
  return match[1];
}

async function smokeRuntime(output, bodyFragment, label) {
  const window = createWindow();
  try {
    window.document.body.innerHTML = bodyFragment;
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false;
      },
    });
    window.IntersectionObserver = undefined;
    mockMotionGeometry(window);

    const figure = window.document.querySelector("#retry-storm");
    assert.ok(figure, `${label} should contain the figure element`);
    assert.equal(figure.getAttribute("data-kx-from"), "slow");
    assert.equal(figure.getAttribute("data-kx-to"), "outage");
    assert.equal(figure.getAttribute("data-kx-duration"), "100");

    const script = extractInlineScript(output);
    window.eval(script);
    assert.ok(window.KinexMotion, `${label} runtime should load`);
    assert.equal(
      window.KinexMotion.inspect(figure).ok,
      true,
      `${label} runtime should accept the exported figure`,
    );

    const initialState = figure.getAttribute("data-kx-state");
    assert.ok(
      initialState === "playing" || initialState === "done",
      `${label} figure should initialize (state ${initialState})`,
    );
    assert.equal(figure.getAttribute("data-kx-runs"), "1");
    assert.equal(figure.querySelectorAll("[data-kx-replay]").length, 0);
    assert.ok(figure.querySelectorAll(".kx-stage").length >= 1);

    if (initialState === "playing") await waitForState(figure, "done");
    assert.equal(figure.getAttribute("data-kx-state"), "done");

    window.KinexMotion.play(figure);
    assert.equal(figure.getAttribute("data-kx-runs"), "2");
    if (figure.getAttribute("data-kx-state") === "playing") {
      await waitForState(figure, "done");
    }
    assert.equal(figure.getAttribute("data-kx-state"), "done");
    assert.equal(figure.querySelectorAll(".kx-stage").length, 1);
  } finally {
    window.close();
  }
}

test("happy-dom runtime smoke: standalone HTML and embed are initialized and playable", async () => {
  const spec = loadSpec("retry-storm.json");
  const fastSpec = {
    ...spec,
    figures: [{ ...spec.figures[0], duration: 100 }],
  };
  assert.equal(validateDocument(fastSpec).ok, true);

  const html = exportMotion(fastSpec, { format: "html" });
  assert.equal(html.ok, true);
  await smokeRuntime(html.output, extractBodyFragment(html.output), "html");

  const embed = exportMotion(fastSpec, { format: "embed" });
  assert.equal(embed.ok, true);
  assert.ok(!/<body\b/i.test(embed.output));
  await smokeRuntime(embed.output, embed.output, "embed");
});
