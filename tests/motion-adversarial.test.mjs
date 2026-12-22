/* Kinex explanation motion: adversarial and boundary tests. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseHtml } from "node-html-parser";

import {
  HTML_LIMIT,
  MAX_CAPTION,
  MAX_DESCRIPTION,
  MAX_DURATION,
  MAX_FIGURES,
  MAX_INPUTS,
  MAX_NODES,
  MAX_NODE_NOTE,
  MAX_NODE_TITLE,
  MAX_TITLE,
  MAX_VIA,
  MIN_DURATION,
  compile,
  compileMarkdown,
  exportMotion,
  importMotionHtml,
  normalizeDocument,
  validateDocument,
} from "../src/motion/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "kinex-motion.js");

function baseDoc(overrides = {}) {
  return {
    schemaVersion: 1,
    title: "Safe document",
    description: "A safe description.",
    figures: [
      {
        primitive: "cause",
        caption: "A causes B.",
        from: "a",
        to: "b",
        duration: 1100,
        nodes: [
          { id: "a", title: "Alpha", note: "First note" },
          { id: "b", title: "Beta" },
        ],
      },
    ],
    ...overrides,
  };
}

function codes(result) {
  return result.errors.map((error) => error.code);
}

/** Names of event-handler attributes on parsed elements (not escaped text or script source). */
function eventAttributeNames(markup) {
  return parseHtml(markup)
    .querySelectorAll("*")
    .flatMap((element) => Object.keys(element.attributes || {}))
    .filter((name) => /^on/i.test(name));
}

function assertRejected(input, expectedCode) {
  const result = validateDocument(input);
  assert.equal(result.ok, false);
  if (expectedCode) assert.ok(codes(result).includes(expectedCode), JSON.stringify(result.errors));
  const compiled = compile(input);
  assert.equal(compiled.ok, false);
  assert.equal(compiled.html, "");
  for (const format of ["html", "svg", "embed"]) {
    const exported = exportMotion(input, { format });
    assert.equal(exported.ok, false);
    assert.equal(exported.output, "");
  }
}

test("XSS payloads in every text field stay escaped in all exports", () => {
  const payload = `<script>alert("x")</script><img src=x onerror=alert(1)> & "quoted" 'single'`;
  const spec = baseDoc({
    title: payload,
    description: payload,
    figures: [
      {
        primitive: "cause",
        id: "fig",
        caption: payload,
        from: "a",
        to: "b",
        nodes: [
          { id: "a", title: payload, note: payload },
          { id: "b", title: payload, note: payload },
        ],
      },
    ],
  });
  assert.equal(validateDocument(spec).ok, true);

  for (const format of ["html", "embed"]) {
    const exported = exportMotion(spec, { format });
    assert.equal(exported.ok, true);
    const output = exported.output;
    assert.equal((output.match(/<script\b/gi) || []).length, 1, `${format}: only inline runtime`);
    assert.doesNotMatch(output, /<img\b/i);
    assert.doesNotMatch(output, /<script>alert/i);
    assert.deepEqual(eventAttributeNames(output), [], `${format}: no event handler attributes`);
    assert.ok(output.includes("&lt;script&gt;"));
    assert.ok(output.includes("&lt;img src=x onerror=alert(1)&gt;"));
    assert.ok(output.includes("&quot;quoted&quot;"));
    assert.ok(output.includes("&#39;single&#39;") || output.includes("&#x27;single&#x27;") || output.includes("'single'"));
  }

  const svg = exportMotion(spec, { format: "svg" });
  assert.equal(svg.ok, true);
  assert.doesNotMatch(svg.output, /<script/i);
  assert.doesNotMatch(svg.output, /<img\b/i);
  assert.deepEqual(eventAttributeNames(svg.output), [], "svg: no event handler attributes");
  assert.ok(svg.output.includes("&lt;script&gt;"));
  assert.ok(svg.output.includes("&lt;img src=x onerror=alert(1)&gt;"));

  const compiled = compile(spec);
  assert.equal(compiled.ok, true);
  assert.doesNotMatch(compiled.html, /<script/i);
  assert.doesNotMatch(compiled.html, /<img\b/i);
});

test("attribute injection through ids is rejected before rendering", () => {
  const hostileIds = [
    'x" onmouseover="alert(1)',
    "x' onclick='alert(1)",
    "x><script>alert(1)</script>",
    "x\nid=y",
    "1starts-with-digit",
    "x".repeat(65),
    "",
    "has space",
  ];
  for (const id of hostileIds) {
    assertRejected(
      baseDoc({
        figures: [
          {
            primitive: "cause",
            from: id,
            to: "b",
            nodes: [
              { id, title: "Alpha" },
              { id: "b", title: "Beta" },
            ],
          },
        ],
      }),
      "E_INVALID_ID",
    );
  }
  const figureId = baseDoc();
  figureId.figures[0].id = 'f" onmouseover="alert(1)';
  assertRejected(figureId, "E_INVALID_ID");
});

test("prototype-pollution keys are rejected without touching Object.prototype", () => {
  const hostile = JSON.parse(
    '{"title":"T","figures":[{"primitive":"cause","from":"a","to":"b","nodes":[{"id":"a","title":"A"},{"id":"b","title":"B"}]}],"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted2":true}}}',
  );
  const result = validateDocument(hostile);
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes("E_UNKNOWN_FIELD"));
  assert.equal({}.polluted, undefined);
  assert.equal({}.polluted2, undefined);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(Object.prototype.polluted2, undefined);

  const nested = baseDoc();
  nested.figures[0].__proto__ = { polluted: true };
  nested.figures[0].constructor = { polluted: true };
  assertRejected(nested, "E_UNKNOWN_FIELD");

  const figureWithProto = JSON.parse(
    '{"primitive":"cause","from":"a","to":"b","constructor":"evil","nodes":[{"id":"a","title":"A","__proto__":{"x":1}},{"id":"b","title":"B"}]}',
  );
  assertRejected(baseDoc({ figures: [figureWithProto] }), "E_UNKNOWN_FIELD");
  assert.equal({}.x, undefined);

  for (const format of [undefined, null, {}, [], "constructor", "__proto__", "toString"]) {
    const exported = exportMotion(baseDoc(), { format });
    assert.equal(exported.ok, false);
    assert.equal(exported.output, "");
    assert.ok(exported.errors.some((error) => error.code === "E_UNSUPPORTED_FORMAT"));
  }
});

test("document, figure, node and primitive count limits reject oversized inputs", () => {
  const figure = baseDoc().figures[0];
  assertRejected(baseDoc({ figures: Array.from({ length: MAX_FIGURES + 1 }, (_, i) => ({
    ...figure,
    id: `f${i}`,
    from: `a${i}`,
    to: `b${i}`,
    nodes: [
      { id: `a${i}`, title: "A" },
      { id: `b${i}`, title: "B" },
    ],
  })) }), "E_LIMIT");

  const tooManyNodes = {
    primitive: "aggregate",
    inputs: Array.from({ length: 8 }, (_, i) => `n${i}`),
    target: "n8",
    nodes: Array.from({ length: MAX_NODES + 1 }, (_, i) => ({ id: `n${i}`, title: `Node ${i}` })),
  };
  assertRejected(baseDoc({ figures: [tooManyNodes] }), "E_LIMIT");

  const via = {
    primitive: "flow",
    from: "a",
    to: "b",
    via: Array.from({ length: MAX_VIA + 1 }, (_, i) => `v${i}`),
    nodes: [{ id: "a", title: "A" }, ...Array.from({ length: MAX_VIA + 1 }, (_, i) => ({ id: `v${i}`, title: "V" })), { id: "b", title: "B" }],
  };
  assertRejected(baseDoc({ figures: [via] }), "E_LIMIT");

  const inputs = {
    primitive: "aggregate",
    inputs: Array.from({ length: MAX_INPUTS + 1 }, (_, i) => `i${i}`),
    target: "t",
    nodes: [...Array.from({ length: MAX_INPUTS + 1 }, (_, i) => ({ id: `i${i}`, title: "I" })), { id: "t", title: "T" }],
  };
  assertRejected(baseDoc({ figures: [inputs] }), "E_LIMIT");

  assertRejected(baseDoc({ title: "x".repeat(MAX_TITLE + 1) }), "E_LIMIT");
  assertRejected(baseDoc({ title: "   " }), "E_REQUIRED");
  assertRejected(baseDoc({ description: "x".repeat(MAX_DESCRIPTION + 1) }), "E_LIMIT");
  const longText = {
    ...baseDoc().figures[0],
    caption: "x".repeat(MAX_CAPTION + 1),
    nodes: [
      { id: "a", title: "x".repeat(MAX_NODE_TITLE + 1), note: "x".repeat(MAX_NODE_NOTE + 1) },
      { id: "b", title: "B" },
    ],
  };
  assertRejected(baseDoc({ figures: [longText] }), "E_LIMIT");
  assertRejected(baseDoc({ figures: [] }), "E_REQUIRED");
});

test("duration and scalar type boundaries reject non-finite and wrong types", () => {
  for (const duration of [MIN_DURATION - 1, MAX_DURATION + 1, NaN, Infinity, -Infinity, "1100", true, null, {}, []]) {
    const spec = baseDoc();
    spec.figures[0].duration = duration;
    const result = validateDocument(spec);
    assert.equal(result.ok, false, String(duration));
    assert.ok(result.errors.length > 0);
  }
  for (const duration of [MIN_DURATION, MAX_DURATION, 1100.5]) {
    const spec = baseDoc();
    spec.figures[0].duration = duration;
    assert.equal(validateDocument(spec).ok, true, String(duration));
  }
  for (const bad of [null, undefined, [], "string", 42, true, Symbol("x"), () => {}, 10n]) {
    assert.doesNotThrow(() => validateDocument(bad));
    assert.equal(validateDocument(bad).ok, false);
  }
  assert.doesNotThrow(() => validateDocument({ title: "T", figures: [{ primitive: "cause", nodes: "nope" }] }));
  assertRejected(baseDoc({ title: 5 }));
  assertRejected(baseDoc({ figures: {} }));
});

test("duplicate ids, repeated references, self references and unused nodes are rejected", () => {
  const duplicateDoc = baseDoc();
  duplicateDoc.figures[0].nodes[1].id = "a";
  duplicateDoc.figures[0].to = "a";
  assert.ok(codes(validateDocument(duplicateDoc)).includes("E_DUPLICATE_ID"));

  const crossFigure = baseDoc({
    figures: [
      baseDoc().figures[0],
      {
        primitive: "flow",
        from: "c",
        to: "d",
        caption: "Second.",
        nodes: [{ id: "c", title: "C" }, { id: "a", title: "Duplicate a" }, { id: "d", title: "D" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(crossFigure)).includes("E_DUPLICATE_ID"));

  const selfRef = baseDoc();
  selfRef.figures[0].to = "a";
  selfRef.figures[0].nodes[1].id = "a";
  assert.ok(codes(validateDocument(selfRef)).includes("E_DUPLICATE_ID") || codes(validateDocument(selfRef)).includes("E_SELF_REF"));

  const selfCause = baseDoc();
  selfCause.figures[0].to = "a";
  selfCause.figures[0].nodes = [{ id: "a", title: "A" }, { id: "b", title: "B" }];
  assert.ok(codes(validateDocument(selfCause)).includes("E_SELF_REF") || codes(validateDocument(selfCause)).includes("E_UNUSED_NODE"));

  const duplicateRefs = baseDoc({
    figures: [
      {
        primitive: "flow",
        from: "a",
        to: "b",
        via: ["v", "v"],
        nodes: [{ id: "a", title: "A" }, { id: "v", title: "V" }, { id: "b", title: "B" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(duplicateRefs)).includes("E_DUPLICATE_REF"));

  const inputsDuplicate = baseDoc({
    figures: [
      {
        primitive: "aggregate",
        inputs: ["a", "a"],
        target: "b",
        nodes: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(inputsDuplicate)).includes("E_DUPLICATE_REF"));

  const targetInInputs = baseDoc({
    figures: [
      {
        primitive: "aggregate",
        inputs: ["a", "b"],
        target: "a",
        nodes: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(targetInInputs)).includes("E_VIA_INVALID"));

  const dangling = baseDoc();
  dangling.figures[0].to = "missing";
  assert.ok(codes(validateDocument(dangling)).includes("E_DANGLING_REF"));

  const unused = baseDoc();
  unused.figures[0].nodes.push({ id: "extra", title: "Extra" });
  assert.ok(codes(validateDocument(unused)).includes("E_UNUSED_NODE"));

  const viaIncludesEndpoint = baseDoc({
    figures: [
      {
        primitive: "flow",
        from: "a",
        to: "b",
        via: ["a"],
        nodes: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(viaIncludesEndpoint)).includes("E_VIA_INVALID"));

  const emptyVia = baseDoc({
    figures: [
      {
        primitive: "flow",
        from: "a",
        to: "b",
        via: [],
        nodes: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
      },
    ],
  });
  assert.ok(codes(validateDocument(emptyVia)).includes("E_VIA_INVALID"));
});

test("HTML import rejects nested, dangling, duplicate, and non-motion markup without throwing", () => {
  const nested = `<figure data-kx="cause" data-kx-from="a" data-kx-to="b"><div id="a">A</div><div id="b">B</div><figure data-kx="cause" data-kx-from="c" data-kx-to="d"><div id="c">C</div><div id="d">D</div></figure></figure>`;
  const nestedResult = importMotionHtml(nested);
  assert.equal(nestedResult.ok, false);
  assert.ok(nestedResult.errors.some((error) => error.code === "E_NESTED_FIGURE"));

  const duplicate = `<figure data-kx="cause" data-kx-from="a" data-kx-to="b"><div id="a">A</div><div id="a">A2</div><div id="b">B</div></figure>`;
  const duplicateResult = importMotionHtml(duplicate);
  assert.equal(duplicateResult.ok, false);
  assert.ok(duplicateResult.errors.some((error) => error.code === "E_DUPLICATE_ID"));

  const dangling = `<figure data-kx="cause" data-kx-from="a" data-kx-to="missing"><div id="a">A</div></figure>`;
  const danglingResult = importMotionHtml(dangling);
  assert.equal(danglingResult.ok, false);
  assert.ok(danglingResult.errors.some((error) => error.code === "E_DANGLING_REF"));

  const noMotion = importMotionHtml("<html><body><p>Nothing to see</p></body></html>");
  assert.equal(noMotion.ok, false);
  assert.equal(noMotion.errors[0].code, "E_INVALID_HTML");

  for (const bad of [null, undefined, 42, {}, [], true, Symbol("x")]) {
    assert.doesNotThrow(() => importMotionHtml(bad));
    assert.equal(importMotionHtml(bad).ok, false);
  }
  assert.equal(importMotionHtml("x".repeat(HTML_LIMIT + 1)).errors[0].code, "E_LIMIT");
  assert.doesNotThrow(() => importMotionHtml("<div>".repeat(5000)));
  assert.doesNotThrow(() => importMotionHtml("<figure data-kx='cause' data-kx-from='a' data-kx-to='b'>"));
});

test("Markdown fences are replaced atomically and hostile text never becomes markup", () => {
  const spec = baseDoc({ title: "<b>Not bold</b>", description: "``` not a fence" });
  spec.figures[0].nodes[0].title = "<b>Not bold</b>";
  const fence = JSON.stringify(spec);
  const markdown = `Intro <script>alert(1)</script>\n\n\`\`\`kx\n${fence}\n\`\`\`\n\nOutro\n`;
  const result = compileMarkdown(markdown);
  assert.equal(result.ok, true);
  // Prose outside fences is preserved verbatim by design; only fence content is escaped.
  assert.ok(result.html.includes("Intro <script>alert(1)</script>"));
  assert.ok(result.html.includes("<figure"));
  assert.ok(result.html.includes("&lt;b&gt;Not bold&lt;/b&gt;"));
  assert.doesNotMatch(result.html, /\[object Object\]/);
  assert.doesNotMatch(result.html, /```kx/);

  const invalidFence = "before\n\n```kx\n<script>alert('x')</script>\n```\n\nafter";
  const invalid = compileMarkdown(invalidFence);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors[0].code, "E_INVALID_JSON");
  assert.equal(invalid.html, invalidFence);

  const invalidDocFence = "before\n\n```kx\n{\"title\":\"T\"}\n```\n\nafter";
  const invalidDoc = compileMarkdown(invalidDocFence);
  assert.equal(invalidDoc.ok, false);
  assert.equal(invalidDoc.html, invalidDocFence);
  assert.ok(invalidDoc.errors.every((error) => error.path.startsWith("/fences/0")));

  const secondBlockBad = "```kx\n" + JSON.stringify(baseDoc()) + "\n```\n\n```kx\n{bad\n```";
  const atomic = compileMarkdown(secondBlockBad);
  assert.equal(atomic.ok, false);
  assert.equal(atomic.html, secondBlockBad);
  assert.ok(atomic.errors.some((error) => error.path.startsWith("/fences/1")));

  const noFence = compileMarkdown("# Plain *markdown* only\n");
  assert.equal(noFence.ok, false);
  assert.equal(noFence.errors[0].code, "E_NO_KX_BLOCK");
  assert.equal(noFence.html, "# Plain *markdown* only\n");
  assert.equal(compileMarkdown(123).errors[0].code, "E_TYPE");

  const unclosed = "```kx\n" + JSON.stringify(baseDoc()) + "\n";
  assert.equal(compileMarkdown(unclosed).ok, false);

  const tooBig = "```kx\n" + "x".repeat(1_000_001) + "\n```";
  assert.ok(codes(compileMarkdown(tooBig)).includes("E_LIMIT"));
});

test("SVG and HTML exports contain no event handlers, external assets or script in SVG", () => {
  const spec = baseDoc({
    title: "Entity & <tag> \"q\" 'a' ]]>",
    description: "CDATA <![CDATA[ x ]]> and https://evil.example/x.png",
    figures: [
      {
        primitive: "flow",
        id: "f",
        caption: "Caption with ]]> and <script>alert(1)</script> http://evil.example/a",
        from: "a",
        via: ["m"],
        to: "b",
        duration: 1400,
        nodes: [
          { id: "a", title: "A & B < C", note: "note <img src=x onerror=alert(1)>" },
          { id: "m", title: "M \"quoted\"", note: "https://evil.example/b" },
          { id: "b", title: "B ]]>", note: "`backtick`" },
        ],
      },
    ],
  });
  const svg = exportMotion(spec, { format: "svg" });
  assert.equal(svg.ok, true);
  assert.doesNotMatch(svg.output, /<script/i);
  assert.deepEqual(eventAttributeNames(svg.output), [], "svg: no event handler attributes");
  assert.doesNotMatch(svg.output, /javascript:/i);
  assert.doesNotMatch(svg.output, /href\s*=/i);
  assert.ok(!/https?:\/\//i.test(svg.output) || svg.output.match(/https?:\/\//gi).every((url) => url.toLowerCase() === "http://"));
  const urls = svg.output.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  assert.deepEqual(urls, ["http://www.w3.org/2000/svg"]);

  const html = exportMotion(spec, { format: "html" });
  assert.equal(html.ok, true);
  assert.deepEqual(eventAttributeNames(html.output), [], "html: no event handler attributes");
  assert.doesNotMatch(html.output, /(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
  assert.doesNotMatch(html.output, /<link\b/i);
  assert.doesNotMatch(html.output, /@import\b/i);
  assert.doesNotMatch(html.output, /<img\b/i);
  assert.equal((html.output.match(/<script\b/gi) || []).length, 1);
  assert.ok(!html.output.includes("javascript:"));

  const embed = exportMotion(spec, { format: "embed" });
  assert.equal(embed.ok, true);
  assert.doesNotMatch(embed.output, /<html\b|<!doctype|<body\b/i);
  assert.deepEqual(eventAttributeNames(embed.output), [], "embed: no event handler attributes");
  assert.equal((embed.output.match(/<script\b/gi) || []).length, 1);
});

test("repeated validation and export of hostile JSON values is deterministic and total", () => {
  const values = [
    null,
    undefined,
    true,
    false,
    0,
    -1,
    "",
    "text",
    [],
    {},
    { title: "T" },
    { title: "T", figures: [] },
    { title: "T", figures: [null] },
    { title: "T", figures: [{}] },
    { title: "T", figures: [{ primitive: "unknown", nodes: [] }] },
    { title: "T", figures: [{ primitive: "aggregate", inputs: ["a"], target: "b", nodes: [{ id: "a", title: "A" }, { id: "b", title: "B" }] }] },
    JSON.parse('{"title":"T","figures":[{"primitive":"cause","from":"a","to":"a","nodes":[{"id":"a","title":"A"}]}]}'),
  ];
  for (const value of values) {
    const first = validateDocument(value);
    const second = validateDocument(value);
    assert.deepEqual(first, second);
    assert.equal(first.ok, false);
    assert.ok(first.errors.length > 0);
    assert.equal(compile(value).html, "");
    assert.equal(exportMotion(value, { format: "svg" }).output, "");
    assert.doesNotThrow(() => JSON.stringify(first));
  }
  const good = baseDoc();
  assert.deepEqual(validateDocument(good), validateDocument(good));
  assert.equal(compile(good).html, compile(good).html);
  assert.equal(exportMotion(good, { format: "html" }).output, exportMotion(good, { format: "html" }).output);
  assert.equal(exportMotion(good, { format: "svg" }).output, exportMotion(good, { format: "svg" }).output);
  assert.equal(exportMotion(good, { format: "embed" }).output, exportMotion(good, { format: "embed" }).output);
});

test("normalization never mutates input and rejects invalid documents with structured errors", () => {
  const spec = baseDoc();
  const before = JSON.stringify(spec);
  const normalized = normalizeDocument(spec);
  assert.equal(JSON.stringify(spec), before);
  assert.notEqual(normalized, spec);
  normalized.title = "Other";
  assert.equal(spec.title, "Safe document");

  const invalid = baseDoc();
  invalid.figures[0].duration = MAX_DURATION + 100;
  assert.throws(() => normalizeDocument(invalid), (error) => {
    assert.ok(Array.isArray(error.errors));
    assert.ok(error.errors.some((item) => item.code === "E_DURATION_RANGE"));
    return true;
  });
});

test("CLI handles adversarial stdin without hanging or emitting raw errors to stdout", () => {
  const malformed = spawnSync(process.execPath, [BIN, "validate", "-"], {
    input: '{"title":"T","figures":[null]}',
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(malformed.status, 1);
  const parsed = JSON.parse(malformed.stdout);
  assert.equal(parsed.ok, false);
  assert.ok(parsed.errors.every((error) => typeof error.code === "string"));

  const emptyCompile = spawnSync(process.execPath, [BIN, "compile", "-"], {
    input: "",
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(emptyCompile.status, 1);
  assert.equal(emptyCompile.stdout, "");
  const report = JSON.parse(emptyCompile.stderr);
  assert.equal(report.ok, false);

  const hugeValidate = spawnSync(process.execPath, [BIN, "validate", "-"], {
    input: "x".repeat(2_000_000),
    encoding: "utf8",
    timeout: 15000,
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.equal(hugeValidate.status, 1);
  assert.equal(JSON.parse(hugeValidate.stdout).errors[0].code, "E_INVALID_JSON");
});
