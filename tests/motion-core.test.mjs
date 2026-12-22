/* Independent contract tests for the Kinex explanation motion core.
 * Contract: docs/MOTION-LAYER.md sections 2-4, 7, 8, 10.
 * Only public/in-module core behavior is asserted; messages are not pinned.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_DURATION,
  MAX_DURATION,
  MIN_DURATION,
  PRIMITIVES,
  SCHEMA_VERSION,
  normalizeDocument,
  sortErrors,
  validateDocument,
  validateSpec,
} from "../src/motion/core/model.js";
import {
  escapeHtml,
  orderedNodes,
  renderDocumentHtml,
  renderFigure,
} from "../src/motion/core/render.js";
import { compileMarkdown } from "../src/motion/core/markdown.js";
import { importMotionHtml } from "../src/motion/core/html-import.js";

// ---------------------------------------------------------------------------
// Fixtures and assertion helpers
// ---------------------------------------------------------------------------

function causeFigure(overrides = {}) {
  return {
    primitive: "cause",
    from: "a",
    to: "b",
    nodes: [
      { id: "a", title: "Alpha" },
      { id: "b", title: "Beta" },
    ],
    ...overrides,
  };
}

function flowFigure(overrides = {}) {
  return {
    primitive: "flow",
    from: "a",
    via: ["b", "c"],
    to: "d",
    nodes: [
      { id: "d", title: "Delta" },
      { id: "c", title: "Charlie" },
      { id: "a", title: "Alpha" },
      { id: "b", title: "Bravo" },
    ],
    ...overrides,
  };
}

function aggregateFigure(overrides = {}) {
  return {
    primitive: "aggregate",
    inputs: ["a", "b"],
    target: "t",
    nodes: [
      { id: "t", title: "Total" },
      { id: "b", title: "Beta" },
      { id: "a", title: "Alpha" },
    ],
    ...overrides,
  };
}

function doc(figures = [causeFigure()], extra = {}) {
  return { title: "Test Document", figures, ...extra };
}

// A valid document containing one figure of each primitive with unique IDs.
function distinctDoc(extra = {}) {
  return {
    title: "Three Primitives",
    description: "Cause, flow, and aggregate together.",
    figures: [
      {
        primitive: "cause",
        id: "fig-cause",
        from: "ca",
        to: "cb",
        nodes: [
          { id: "ca", title: "Cause A", note: "cause note" },
          { id: "cb", title: "Cause B" },
        ],
      },
      {
        primitive: "flow",
        id: "fig-flow",
        from: "fa",
        via: ["fb", "fc"],
        to: "fd",
        nodes: [
          { id: "fd", title: "Flow D" },
          { id: "fa", title: "Flow A" },
          { id: "fc", title: "Flow C", note: "flow note" },
          { id: "fb", title: "Flow B" },
        ],
      },
      {
        primitive: "aggregate",
        id: "fig-agg",
        inputs: ["ga", "gb"],
        target: "gt",
        nodes: [
          { id: "gt", title: "Agg T" },
          { id: "ga", title: "Agg A" },
          { id: "gb", title: "Agg B", note: "agg note" },
        ],
      },
    ],
    ...extra,
  };
}

function assertError(result, code, path) {
  assert.equal(result.ok, false, `expected an invalid result for ${code}`);
  assert.ok(Array.isArray(result.errors), "errors must be an array");
  const match = result.errors.find(
    (error) =>
      error.code === code && (path === undefined || error.path === path),
  );
  assert.ok(
    match,
    `expected ${code}${path === undefined ? "" : ` at ${path}`}; got ${JSON.stringify(
      result.errors.map((error) => [error.code, error.path]),
    )}`,
  );
  return match;
}

function assertAnyError(result, codes, path) {
  assert.equal(result.ok, false, `expected an invalid result for ${codes}`);
  const match = result.errors.find(
    (error) =>
      codes.includes(error.code) &&
      (path === undefined || error.path === path),
  );
  assert.ok(
    match,
    `expected one of ${codes.join("/")}${
      path === undefined ? "" : ` at ${path}`
    }; got ${JSON.stringify(result.errors.map((error) => [error.code, error.path]))}`,
  );
  return match;
}

function assertNoThrow(spec) {
  let result;
  assert.doesNotThrow(() => {
    result = validateDocument(spec);
  });
  assert.equal(typeof result.ok, "boolean");
  assert.ok(Array.isArray(result.errors));
  assert.equal(result.ok, result.errors.length === 0);
  return result;
}

function renderNormalized(spec) {
  return renderDocumentHtml(normalizeDocument(spec));
}

function fence(spec) {
  return "```kx\n" + JSON.stringify(spec) + "\n```";
}

function importRoundTrip(spec) {
  const normalized = normalizeDocument(spec);
  const html = renderDocumentHtml(normalized);
  const options = { title: normalized.title };
  if (normalized.description !== undefined) {
    options.description = normalized.description;
  }
  const result = importMotionHtml(html, options);
  return { normalized, html, result };
}

// ---------------------------------------------------------------------------
// Model: valid documents and constants
// ---------------------------------------------------------------------------

describe("model: valid documents and constants", () => {
  test("exports the documented constants", () => {
    assert.deepEqual([...PRIMITIVES], ["cause", "flow", "aggregate"]);
    assert.equal(SCHEMA_VERSION, 1);
    assert.equal(DEFAULT_DURATION, 1100);
    assert.equal(MIN_DURATION, 100);
    assert.equal(MAX_DURATION, 10000);
  });

  test("accepts a minimal document for each primitive", () => {
    for (const figures of [
      [causeFigure()],
      [flowFigure()],
      [aggregateFigure()],
    ]) {
      const result = validateDocument(doc(figures));
      assert.deepEqual(result, { ok: true, errors: [] });
    }
  });

  test("accepts all optional fields on a multi-figure document", () => {
    const result = validateDocument(distinctDoc());
    assert.deepEqual(result, { ok: true, errors: [] });
  });

  test("accepts schemaVersion 1", () => {
    const result = validateDocument({ ...doc(), schemaVersion: 1 });
    assert.deepEqual(result, { ok: true, errors: [] });
  });

  test("accepts documented length and duration boundaries", () => {
    const longId = "A" + "b".repeat(63);
    const longFigureId = "F" + "v".repeat(63);
    const spec = {
      title: "t".repeat(160),
      description: "d".repeat(600),
      figures: [
        causeFigure({
          id: longFigureId,
          caption: "c".repeat(500),
          duration: MIN_DURATION,
          from: longId,
          to: "b",
          nodes: [
            { id: longId, title: "t".repeat(120), note: "n".repeat(240) },
            { id: "b", title: "Beta" },
          ],
        }),
        {
          primitive: "cause",
          from: "a2",
          to: "b2",
          duration: MAX_DURATION,
          nodes: [
            { id: "a2", title: "Alpha" },
            { id: "b2", title: "Beta" },
          ],
        },
      ],
    };
    assert.deepEqual(validateDocument(spec), { ok: true, errors: [] });
  });

  test("accepts a fractional duration inside the range", () => {
    const result = validateDocument(doc([causeFigure({ duration: 1200.5 })]));
    assert.deepEqual(result, { ok: true, errors: [] });
  });
});

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

describe("normalization", () => {
  test("trims outer whitespace and preserves internal whitespace", () => {
    const spec = {
      title: "  My  Title  ",
      description: "  A  description  ",
      figures: [
        causeFigure({
          id: "fig-1",
          caption: "  A  caption  ",
          duration: 1200,
          nodes: [
            { id: "a", title: "  Alpha  Two  ", note: "  Some  note  " },
            { id: "b", title: " Beta " },
          ],
        }),
      ],
    };
    const normalized = normalizeDocument(spec);
    assert.equal(normalized.title, "My  Title");
    assert.equal(normalized.description, "A  description");
    assert.equal(normalized.figures[0].caption, "A  caption");
    assert.equal(normalized.figures[0].nodes[0].title, "Alpha  Two");
    assert.equal(normalized.figures[0].nodes[0].note, "Some  note");
  });

  test("defaults duration to 1100 and preserves explicit durations", () => {
    assert.equal(
      normalizeDocument(doc([causeFigure()])).figures[0].duration,
      1100,
    );
    assert.equal(
      normalizeDocument(doc([causeFigure({ duration: 500 })])).figures[0]
        .duration,
      500,
    );
  });

  test("adds schemaVersion and omits absent optional fields", () => {
    const normalized = normalizeDocument(doc([causeFigure()]));
    assert.equal(normalized.schemaVersion, 1);
    assert.equal("description" in normalized, false);
    const figure = normalized.figures[0];
    assert.deepEqual(figure, {
      primitive: "cause",
      duration: 1100,
      from: "a",
      to: "b",
      nodes: [
        { id: "a", title: "Alpha" },
        { id: "b", title: "Beta" },
      ],
    });
    assert.equal("id" in figure, false);
    assert.equal("caption" in figure, false);
    assert.equal("note" in figure.nodes[0], false);
  });

  test("orders nodes semantically for all three primitives", () => {
    const cause = normalizeDocument(doc([causeFigure()]));
    assert.deepEqual(
      cause.figures[0].nodes.map((node) => node.id),
      ["a", "b"],
    );

    const flowSpec = doc([
      flowFigure({ nodes: causeFigure().nodes.concat([
        { id: "c", title: "Charlie" },
        { id: "d", title: "Delta" },
      ]) }),
    ]);
    // Use a shuffled declaration order for the flow nodes.
    flowSpec.figures[0].nodes = [
      { id: "d", title: "Delta" },
      { id: "b", title: "Bravo" },
      { id: "c", title: "Charlie" },
      { id: "a", title: "Alpha" },
    ];
    const flow = normalizeDocument(flowSpec);
    assert.deepEqual(
      flow.figures[0].nodes.map((node) => node.id),
      ["a", "b", "c", "d"],
    );

    const aggregateSpec = doc([
      aggregateFigure({
        inputs: ["b", "a"],
        nodes: [
          { id: "t", title: "Total" },
          { id: "b", title: "Beta" },
          { id: "a", title: "Alpha" },
        ],
      }),
    ]);
    const aggregate = normalizeDocument(aggregateSpec);
    assert.deepEqual(aggregate.figures[0].inputs, ["b", "a"]);
    assert.deepEqual(
      aggregate.figures[0].nodes.map((node) => node.id),
      ["b", "a", "t"],
    );
  });

  test("does not mutate the input document and is idempotent", () => {
    const spec = distinctDoc();
    const before = structuredClone(spec);
    const once = normalizeDocument(spec);
    assert.deepEqual(spec, before);
    const twice = normalizeDocument(once);
    assert.deepEqual(twice, once);
    assert.deepEqual(normalizeDocument(twice), once);
  });

  test("omits via on flow figures that do not declare it", () => {
    const spec = doc([
      {
        primitive: "flow",
        from: "a",
        to: "b",
        nodes: causeFigure().nodes,
      },
    ]);
    const normalized = normalizeDocument(spec);
    assert.equal("via" in normalized.figures[0], false);
  });

  test("throws on invalid input with a structured .errors array", () => {
    assert.throws(
      () => normalizeDocument({ title: "", figures: [] }),
      (error) => {
        assert.ok(Array.isArray(error.errors));
        assert.ok(
          error.errors.some(
            (item) => item.code === "E_REQUIRED" && item.path === "/title",
          ),
        );
        assert.ok(
          error.errors.some(
            (item) => item.code === "E_REQUIRED" && item.path === "/figures",
          ),
        );
        return true;
      },
    );
  });

  test("validateSpec is an alias of validateDocument", () => {
    assert.equal(validateSpec, validateDocument);
  });
});

// ---------------------------------------------------------------------------
// Validation: document level
// ---------------------------------------------------------------------------

describe("validation: document-level errors", () => {
  test("E_NOT_OBJECT at the root for non-object JSON values", () => {
    for (const value of [null, [], "text", 42, true]) {
      const result = assertNoThrow(value);
      assertError(result, "E_NOT_OBJECT", "");
    }
  });

  test("rejects unknown document fields and escapes JSON Pointer segments", () => {
    assertError(
      validateDocument({ ...doc(), extra: true }),
      "E_UNKNOWN_FIELD",
      "/extra",
    );
    assertError(
      validateDocument({ ...doc(), "a/b~c": true }),
      "E_UNKNOWN_FIELD",
      "/a~1b~0c",
    );
    const proto = JSON.parse(
      '{"title":"T","figures":[],"__proto__":{"polluted":true}}',
    );
    assertError(validateDocument(proto), "E_UNKNOWN_FIELD", "/__proto__");
    assert.equal({}.polluted, undefined);
    assertError(
      validateDocument({ title: "T", figures: [], constructor: {} }),
      "E_UNKNOWN_FIELD",
      "/constructor",
    );
  });

  test("title is required, a string, non-empty, and at most 160 chars", () => {
    assertError(
      validateDocument({ figures: [causeFigure()] }),
      "E_REQUIRED",
      "/title",
    );
    assertError(
      validateDocument({ title: "   ", figures: [causeFigure()] }),
      "E_REQUIRED",
      "/title",
    );
    assertError(
      validateDocument({ title: 7, figures: [causeFigure()] }),
      "E_TYPE",
      "/title",
    );
    assertError(
      validateDocument({ title: "a".repeat(161), figures: [causeFigure()] }),
      "E_LIMIT",
      "/title",
    );
  });

  test("description is optional, a non-empty string, and at most 600 chars", () => {
    assertError(
      validateDocument({ ...doc(), description: "" }),
      "E_REQUIRED",
      "/description",
    );
    assertError(
      validateDocument({ ...doc(), description: 5 }),
      "E_TYPE",
      "/description",
    );
    assertError(
      validateDocument({ ...doc(), description: "a".repeat(601) }),
      "E_LIMIT",
      "/description",
    );
  });

  test("figures is required, an array, non-empty, and at most 12", () => {
    assertError(
      validateDocument({ title: "T" }),
      "E_REQUIRED",
      "/figures",
    );
    assertError(
      validateDocument({ title: "T", figures: "nope" }),
      "E_TYPE",
      "/figures",
    );
    assertError(
      validateDocument({ title: "T", figures: [] }),
      "E_REQUIRED",
      "/figures",
    );
    const many = Array.from({ length: 13 }, (_, index) => ({
      primitive: "cause",
      from: `a${index}`,
      to: `b${index}`,
      nodes: [
        { id: `a${index}`, title: "A" },
        { id: `b${index}`, title: "B" },
      ],
    }));
    assertError(
      validateDocument({ title: "T", figures: many }),
      "E_LIMIT",
      "/figures",
    );
  });

  test("E_UNSUPPORTED_VERSION for any schemaVersion other than 1", () => {
    for (const version of [0, 2, "1", null]) {
      assertError(
        validateDocument({ ...doc(), schemaVersion: version }),
        "E_UNSUPPORTED_VERSION",
        "/schemaVersion",
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Validation: figure, node, and field errors
// ---------------------------------------------------------------------------

describe("validation: figure, node, and field errors", () => {
  test("non-object figure entries are rejected", () => {
    for (const figure of [null, [], "x", 3]) {
      assertAnyError(
        validateDocument({ title: "T", figures: [figure] }),
        ["E_TYPE", "E_NOT_OBJECT"],
        "/figures/0",
      );
    }
  });

  test("non-object node entries are rejected", () => {
    for (const node of [null, [], "x", 3]) {
      assertAnyError(
        validateDocument(
          doc([causeFigure({ nodes: [node, { id: "b", title: "B" }] })]),
        ),
        ["E_TYPE", "E_NOT_OBJECT"],
        "/figures/0/nodes/0",
      );
    }
  });

  test("rejects unknown figure and node fields", () => {
    assertError(
      validateDocument(doc([causeFigure({ extra: 1 })])),
      "E_UNKNOWN_FIELD",
      "/figures/0/extra",
    );
    assertError(
      validateDocument(doc([causeFigure({ title: "Figure title" })])),
      "E_UNKNOWN_FIELD",
      "/figures/0/title",
    );
    assertError(
      validateDocument(
        doc([
          causeFigure({
            nodes: [
              { id: "a", title: "A", extra: 1 },
              { id: "b", title: "B" },
            ],
          }),
        ]),
      ),
      "E_UNKNOWN_FIELD",
      "/figures/0/nodes/0/extra",
    );
  });

  test("rejects reference fields belonging to another primitive", () => {
    assertError(
      validateDocument(
        doc([
          causeFigure({
            via: ["b"],
            nodes: [
              { id: "a", title: "A" },
              { id: "b", title: "B" },
            ],
          }),
        ]),
      ),
      "E_UNKNOWN_FIELD",
      "/figures/0/via",
    );
    assertError(
      validateDocument(doc([flowFigure({ inputs: ["a", "b"] })])),
      "E_UNKNOWN_FIELD",
      "/figures/0/inputs",
    );
    assertError(
      validateDocument(doc([aggregateFigure({ from: "a" })])),
      "E_UNKNOWN_FIELD",
      "/figures/0/from",
    );
  });

  test("primitive is required and must be cause, flow, or aggregate", () => {
    const withoutPrimitive = causeFigure();
    delete withoutPrimitive.primitive;
    assertError(
      validateDocument(doc([withoutPrimitive])),
      "E_REQUIRED",
      "/figures/0/primitive",
    );
    for (const primitive of ["sequence", "Cause", "", 5, null]) {
      assertError(
        validateDocument(doc([causeFigure({ primitive })])),
        "E_UNKNOWN_PRIMITIVE",
        "/figures/0/primitive",
      );
    }
  });

  test("figure IDs must match the ID pattern", () => {
    for (const id of ["1bad", "bad id", "a.b", "", "-a", "a".repeat(65)]) {
      assertError(
        validateDocument(doc([causeFigure({ id })])),
        "E_INVALID_ID",
        "/figures/0/id",
      );
    }
    assertError(
      validateDocument(doc([causeFigure({ id: 7 })])),
      "E_TYPE",
      "/figures/0/id",
    );
    // Figure ID is optional.
    assert.equal(validateDocument(doc([causeFigure()])).ok, true);
  });

  test("node IDs are required, strings, and match the ID pattern", () => {
    for (const id of ["1bad", "bad id", "a.b", "", "-a", "a".repeat(65)]) {
      assertError(
        validateDocument(
          doc([
            causeFigure({
              nodes: [{ id, title: "A" }, { id: "b", title: "B" }],
            }),
          ]),
        ),
        "E_INVALID_ID",
        "/figures/0/nodes/0/id",
      );
    }
    assertError(
      validateDocument(
        doc([
          causeFigure({
            nodes: [{ title: "A" }, { id: "b", title: "B" }],
          }),
        ]),
      ),
      "E_REQUIRED",
      "/figures/0/nodes/0/id",
    );
    assertError(
      validateDocument(
        doc([
          causeFigure({
            nodes: [{ id: 5, title: "A" }, { id: "b", title: "B" }],
          }),
        ]),
      ),
      "E_TYPE",
      "/figures/0/nodes/0/id",
    );
    // Valid boundary pattern (letter + allowed chars, up to 64 chars).
    const validId = "A1_-" + "x".repeat(60);
    const result = validateDocument(
      doc([
        causeFigure({
          from: validId,
          to: "b",
          nodes: [
            { id: validId, title: "A" },
            { id: "b", title: "B" },
          ],
        }),
      ]),
    );
    assert.equal(result.ok, true);
  });

  test("E_DURATION_RANGE for out-of-range and non-finite durations", () => {
    for (const duration of [
      99,
      10001,
      "1200",
      null,
      NaN,
      Infinity,
      -Infinity,
      true,
    ]) {
      assertError(
        validateDocument(doc([causeFigure({ duration })])),
        "E_DURATION_RANGE",
        "/figures/0/duration",
      );
    }
  });

  test("nodes is required, an array, and has 2-12 entries", () => {
    const withoutNodes = causeFigure();
    delete withoutNodes.nodes;
    assertError(
      validateDocument(doc([withoutNodes])),
      "E_REQUIRED",
      "/figures/0/nodes",
    );
    assertError(
      validateDocument(doc([causeFigure({ nodes: "nope" })])),
      "E_TYPE",
      "/figures/0/nodes",
    );
    assertError(
      validateDocument(
        doc([causeFigure({ to: "a", nodes: [{ id: "a", title: "A" }] })]),
      ),
      "E_LIMIT",
      "/figures/0/nodes",
    );
    const thirteen = [
      { id: "a", title: "A" },
      { id: "b", title: "B" },
      ...Array.from({ length: 11 }, (_, index) => ({
        id: `n${index}`,
        title: "N",
      })),
    ];
    assertError(
      validateDocument(doc([causeFigure({ nodes: thirteen })])),
      "E_LIMIT",
      "/figures/0/nodes",
    );
  });

  test("node title is required, a non-empty string, and at most 120 chars", () => {
    const nodeWith = (overrides) => ({
      id: "a",
      title: "A",
      ...overrides,
    });
    const withoutTitle = { id: "a" };
    assertError(
      validateDocument(
        doc([causeFigure({ nodes: [withoutTitle, { id: "b", title: "B" }] })]),
      ),
      "E_REQUIRED",
      "/figures/0/nodes/0/title",
    );
    for (const title of ["", "   "]) {
      assertError(
        validateDocument(
          doc([
            causeFigure({ nodes: [nodeWith({ title }), { id: "b", title: "B" }] }),
          ]),
        ),
        "E_REQUIRED",
        "/figures/0/nodes/0/title",
      );
    }
    assertError(
      validateDocument(
        doc([
          causeFigure({
            nodes: [nodeWith({ title: 5 }), { id: "b", title: "B" }],
          }),
        ]),
      ),
      "E_TYPE",
      "/figures/0/nodes/0/title",
    );
    assertError(
      validateDocument(
        doc([
          causeFigure({
            nodes: [nodeWith({ title: "a".repeat(121) }), { id: "b", title: "B" }],
          }),
        ]),
      ),
      "E_LIMIT",
      "/figures/0/nodes/0/title",
    );
  });

  test("node note is optional, a non-empty string, and at most 240 chars", () => {
    const nodeWith = (overrides) => ({
      id: "a",
      title: "A",
      ...overrides,
    });
    const make = (note) =>
      doc([
        causeFigure({
          nodes: [nodeWith({ note }), { id: "b", title: "B" }],
        }),
      ]);
    assertError(validateDocument(make("")), "E_REQUIRED", "/figures/0/nodes/0/note");
    assertError(validateDocument(make("   ")), "E_REQUIRED", "/figures/0/nodes/0/note");
    assertError(validateDocument(make(5)), "E_TYPE", "/figures/0/nodes/0/note");
    assertError(
      validateDocument(make("n".repeat(241))),
      "E_LIMIT",
      "/figures/0/nodes/0/note",
    );
    assert.equal(validateDocument(make("n".repeat(240))).ok, true);
  });

  test("figure caption is optional, a non-empty string, and at most 500 chars", () => {
    assertError(
      validateDocument(doc([causeFigure({ caption: "" })])),
      "E_REQUIRED",
      "/figures/0/caption",
    );
    assertError(
      validateDocument(doc([causeFigure({ caption: "   " })])),
      "E_REQUIRED",
      "/figures/0/caption",
    );
    assertError(
      validateDocument(doc([causeFigure({ caption: 5 })])),
      "E_TYPE",
      "/figures/0/caption",
    );
    assertError(
      validateDocument(doc([causeFigure({ caption: "c".repeat(501) })])),
      "E_LIMIT",
      "/figures/0/caption",
    );
    assert.equal(
      validateDocument(doc([causeFigure({ caption: "c".repeat(500) })])).ok,
      true,
    );
  });
});

// ---------------------------------------------------------------------------
// Validation: document-wide IDs and primitive references
// ---------------------------------------------------------------------------

describe("validation: duplicate IDs across the document", () => {
  test("figure-figure collision", () => {
    const figures = [
      causeFigure({ id: "dup" }),
      {
        primitive: "cause",
        id: "dup",
        from: "c",
        to: "d",
        nodes: [
          { id: "c", title: "C" },
          { id: "d", title: "D" },
        ],
      },
    ];
    assertError(
      validateDocument(doc(figures)),
      "E_DUPLICATE_ID",
      "/figures/1/id",
    );
  });

  test("figure-node collision", () => {
    const figure = causeFigure({ id: "a" });
    assertError(
      validateDocument(doc([figure])),
      "E_DUPLICATE_ID",
      "/figures/0/nodes/0/id",
    );
  });

  test("node-node collision in the same figure", () => {
    const figure = causeFigure({
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "a", title: "Again" },
      ],
    });
    assertError(
      validateDocument(doc([figure])),
      "E_DUPLICATE_ID",
      "/figures/0/nodes/2/id",
    );
  });

  test("node-node collision across figures", () => {
    const figures = [
      causeFigure(),
      {
        primitive: "cause",
        from: "a",
        to: "b",
        nodes: [
          { id: "a", title: "Again" },
          { id: "b", title: "Again" },
        ],
      },
    ];
    assertError(
      validateDocument(doc(figures)),
      "E_DUPLICATE_ID",
      "/figures/1/nodes/0/id",
    );
  });

  test("figure id colliding with a node in another figure", () => {
    const figures = [
      causeFigure(),
      {
        primitive: "cause",
        id: "a",
        from: "c",
        to: "d",
        nodes: [
          { id: "c", title: "C" },
          { id: "d", title: "D" },
        ],
      },
    ];
    assertError(
      validateDocument(doc(figures)),
      "E_DUPLICATE_ID",
      "/figures/1/id",
    );
  });
});

describe("validation: primitive references", () => {
  test("cause requires from and to strings matching IDs", () => {
    const cause = causeFigure();
    delete cause.from;
    assertError(
      validateDocument(doc([cause])),
      "E_REQUIRED",
      "/figures/0/from",
    );
    const noTo = causeFigure();
    delete noTo.to;
    assertError(validateDocument(doc([noTo])), "E_REQUIRED", "/figures/0/to");
    assertError(
      validateDocument(doc([causeFigure({ from: 5 })])),
      "E_TYPE",
      "/figures/0/from",
    );
    assertError(
      validateDocument(doc([causeFigure({ from: "bad id" })])),
      "E_INVALID_ID",
      "/figures/0/from",
    );
  });

  test("cause dangling references in from and to", () => {
    assertError(
      validateDocument(doc([causeFigure({ from: "missing" })])),
      "E_DANGLING_REF",
      "/figures/0/from",
    );
    assertError(
      validateDocument(doc([causeFigure({ to: "missing" })])),
      "E_DANGLING_REF",
      "/figures/0/to",
    );
  });

  test("cause and flow reject self references", () => {
    const cause = causeFigure({
      to: "a",
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
      ],
    });
    assertError(
      validateDocument(doc([cause])),
      "E_SELF_REF",
      "/figures/0/to",
    );
    const flow = flowFigure({
      from: "a",
      to: "a",
      via: ["b"],
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
      ],
    });
    assertError(
      validateDocument(doc([flow])),
      "E_SELF_REF",
      "/figures/0/to",
    );
  });

  test("flow via must be non-empty, unique, valid, non-trivial, and at most 8", () => {
    assertError(
      validateDocument(doc([flowFigure({ via: [] })])),
      "E_VIA_INVALID",
      "/figures/0/via",
    );
    const includesFrom = flowFigure({
      via: ["a", "b"],
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "d", title: "D" },
      ],
    });
    assertError(
      validateDocument(doc([includesFrom])),
      "E_VIA_INVALID",
      "/figures/0/via/0",
    );
    const includesTo = flowFigure({
      via: ["b", "d"],
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "d", title: "D" },
      ],
    });
    assertError(
      validateDocument(doc([includesTo])),
      "E_VIA_INVALID",
      "/figures/0/via/1",
    );
    const duplicateVia = flowFigure({
      via: ["b", "b"],
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "d", title: "D" },
      ],
    });
    assertError(
      validateDocument(doc([duplicateVia])),
      "E_DUPLICATE_REF",
      "/figures/0/via/1",
    );
    assertError(
      validateDocument(doc([flowFigure({ via: "b" })])),
      "E_TYPE",
      "/figures/0/via",
    );
    assertError(
      validateDocument(
        doc([
          flowFigure({
            via: ["b", "missing"],
            nodes: [
              { id: "a", title: "A" },
              { id: "b", title: "B" },
              { id: "d", title: "D" },
            ],
          }),
        ]),
      ),
      "E_DANGLING_REF",
      "/figures/0/via/1",
    );
    const viaIds = Array.from({ length: 9 }, (_, index) => `v${index}`);
    const tooManyVia = flowFigure({
      via: viaIds,
      nodes: [
        { id: "a", title: "A" },
        ...viaIds.map((id) => ({ id, title: id })),
        { id: "d", title: "D" },
      ],
    });
    assertError(
      validateDocument(doc([tooManyVia])),
      "E_LIMIT",
      "/figures/0/via",
    );
  });

  test("flow via entries are validated as node IDs", () => {
    assertError(
      validateDocument(
        doc([
          flowFigure({
            via: ["bad id"],
            nodes: [
              { id: "a", title: "A" },
              { id: "d", title: "D" },
            ],
          }),
        ]),
      ),
      "E_INVALID_ID",
      "/figures/0/via/0",
    );
    assertError(
      validateDocument(
        doc([
          flowFigure({
            via: [5],
            nodes: [
              { id: "a", title: "A" },
              { id: "d", title: "D" },
            ],
          }),
        ]),
      ),
      "E_TYPE",
      "/figures/0/via/0",
    );
  });

  test("flow without via is valid", () => {
    const result = validateDocument(
      doc([
        {
          primitive: "flow",
          from: "a",
          to: "b",
          nodes: [
            { id: "a", title: "A" },
            { id: "b", title: "B" },
          ],
        },
      ]),
    );
    assert.deepEqual(result, { ok: true, errors: [] });
  });

  test("aggregate inputs arity, uniqueness, and bounds", () => {
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs: ["a"],
            nodes: [
              { id: "a", title: "A" },
              { id: "t", title: "T" },
            ],
          }),
        ]),
      ),
      "E_AGGREGATE_ARITY",
      "/figures/0/inputs",
    );
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs: ["a", "a"],
            nodes: [
              { id: "a", title: "A" },
              { id: "t", title: "T" },
            ],
          }),
        ]),
      ),
      "E_DUPLICATE_REF",
      "/figures/0/inputs/1",
    );
    const inputs = Array.from({ length: 9 }, (_, index) => `i${index}`);
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs,
            nodes: [
              ...inputs.map((id) => ({ id, title: id })),
              { id: "t", title: "T" },
            ],
          }),
        ]),
      ),
      "E_LIMIT",
      "/figures/0/inputs",
    );
    const aggregate = aggregateFigure();
    delete aggregate.inputs;
    assertError(
      validateDocument(doc([aggregate])),
      "E_REQUIRED",
      "/figures/0/inputs",
    );
    assertError(
      validateDocument(doc([aggregateFigure({ inputs: "a,b" })])),
      "E_TYPE",
      "/figures/0/inputs",
    );
  });

  test("aggregate target cannot also be an input", () => {
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs: ["a", "b", "t"],
            target: "t",
          }),
        ]),
      ),
      "E_VIA_INVALID",
      "/figures/0/inputs/2",
    );
  });

  test("aggregate target and inputs must resolve to nodes in the figure", () => {
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            target: "missing",
            nodes: [
              { id: "a", title: "A" },
              { id: "b", title: "B" },
            ],
          }),
        ]),
      ),
      "E_DANGLING_REF",
      "/figures/0/target",
    );
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs: ["a", "missing"],
            nodes: [
              { id: "a", title: "A" },
              { id: "t", title: "T" },
            ],
          }),
        ]),
      ),
      "E_DANGLING_REF",
      "/figures/0/inputs/1",
    );
    const noTarget = aggregateFigure();
    delete noTarget.target;
    assertError(
      validateDocument(doc([noTarget])),
      "E_REQUIRED",
      "/figures/0/target",
    );
    assertError(
      validateDocument(doc([aggregateFigure({ target: "bad id" })])),
      "E_INVALID_ID",
      "/figures/0/target",
    );
    assertError(
      validateDocument(
        doc([
          aggregateFigure({
            inputs: ["a", "bad id"],
            nodes: [
              { id: "a", title: "A" },
              { id: "t", title: "T" },
            ],
          }),
        ]),
      ),
      "E_INVALID_ID",
      "/figures/0/inputs/1",
    );
  });

  test("every declared node must be referenced at least once", () => {
    const figure = causeFigure({
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "c", title: "C" },
      ],
    });
    assertError(
      validateDocument(doc([figure])),
      "E_UNUSED_NODE",
      "/figures/0/nodes/2",
    );

    const aggregate = aggregateFigure({
      nodes: [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
        { id: "t", title: "T" },
        { id: "extra", title: "Extra" },
      ],
    });
    assertError(
      validateDocument(doc([aggregate])),
      "E_UNUSED_NODE",
      "/figures/0/nodes/3",
    );
  });
});

// ---------------------------------------------------------------------------
// Validation: determinism and hostile input
// ---------------------------------------------------------------------------

describe("validation: determinism and hostile input", () => {
  test("errors are sorted by path, then code, then message", () => {
    const spec = {
      title: "",
      zzz: true,
      figures: [
        {
          primitive: "cause",
          from: "a",
          to: "a",
          duration: 5,
          extra: 1,
          nodes: [
            { id: "a", title: "", bogus: true },
            { id: "bad id", title: "Bad" },
          ],
        },
      ],
    };
    const result = validateDocument(spec);
    assert.equal(result.ok, false);
    assert.ok(result.errors.length >= 6);
    assert.deepEqual(result.errors, sortErrors(result.errors));

    const compare = (a, b) =>
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
      (a.message < b.message ? -1 : a.message > b.message ? 1 : 0);
    for (let index = 1; index < result.errors.length; index += 1) {
      assert.ok(
        compare(result.errors[index - 1], result.errors[index]) <= 0,
        `errors out of order at ${index}`,
      );
    }

    const seen = new Set(
      result.errors.map((error) => `${error.path}\u0000${error.code}\u0000${error.message}`),
    );
    assert.equal(seen.size, result.errors.length, "errors must not repeat");
  });

  test("errors do not depend on object key insertion order", () => {
    const first = {
      title: "",
      zzz: true,
      figures: [
        {
          primitive: "cause",
          from: "a",
          to: "a",
          duration: 5,
          extra: 1,
          nodes: [
            { id: "a", title: "", bogus: true },
            { id: "bad id", title: "Bad" },
          ],
        },
      ],
    };
    const second = {
      zzz: true,
      title: "",
      figures: [
        {
          nodes: [
            { title: "", id: "a", bogus: true },
            { title: "Bad", id: "bad id" },
          ],
          extra: 1,
          duration: 5,
          to: "a",
          from: "a",
          primitive: "cause",
        },
      ],
    };
    assert.deepEqual(validateDocument(second).errors, validateDocument(first).errors);
  });

  test("never throws on hostile or malformed JSON values", () => {
    const hostile = [
      null,
      [],
      "string",
      0,
      true,
      {},
      { title: "T" },
      { title: "T", figures: null },
      { title: "T", figures: "nope" },
      { title: 5, description: {}, figures: [null, [], 7, "x"] },
      {
        title: "T",
        figures: [
          {
            primitive: ["cause"],
            from: {},
            to: [],
            via: {},
            inputs: "x",
            target: null,
            nodes: null,
            duration: {},
          },
        ],
      },
      {
        title: "T",
        figures: [
          {
            primitive: "flow",
            from: "a",
            to: "b",
            via: [null, 3, {}, ["x"]],
            nodes: [null, 5, { id: 9, title: [] }],
          },
        ],
      },
      {
        title: "T",
        figures: [{ primitive: "aggregate", inputs: {}, target: [], nodes: [[]] }],
      },
      {
        title: "T",
        figures: [
          {
            primitive: "cause",
            from: "a",
            to: "b",
            nodes: [
              { id: "a", title: "A" },
              { id: "b", title: "B" },
            ],
            duration: 1n,
          },
        ],
      },
      JSON.parse(
        '{"title":"T","figures":[],"__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}}}',
      ),
      Object.assign(Object.create(null), { title: "T", figures: [] }),
    ];
    for (const value of hostile) {
      const result = assertNoThrow(value);
      assert.equal(result.ok, false);
    }
    assert.equal({}.polluted, undefined);
    assert.equal(Object.prototype.polluted, undefined);

    // A prototype-less object that is otherwise valid is accepted.
    const nullProto = Object.assign(Object.create(null), doc());
    assert.equal(validateDocument(nullProto).ok, true);
  });
});

// ---------------------------------------------------------------------------
// Canonical HTML rendering
// ---------------------------------------------------------------------------

describe("render: canonical HTML", () => {
  test("cause: exact canonical structure and attributes", () => {
    const spec = doc(
      [
        causeFigure({
          caption: "A caption",
          nodes: [
            { id: "a", title: "Alpha", note: "first" },
            { id: "b", title: "Beta" },
          ],
        }),
      ],
      { title: "Doc Title NOT-IN-HTML" },
    );
    const html = renderNormalized(spec);
    const expected = [
      '<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1100">',
      '<div class="kx-motion-stage">',
      '  <div class="kx-node kx-node--source" id="a"><span class="kx-node-title">Alpha</span><span class="kx-node-note">first</span></div>',
      '  <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '  <div class="kx-node kx-node--target" id="b"><span class="kx-node-title">Beta</span></div>',
      "</div>",
      '  <figcaption class="kx-caption">A caption</figcaption>',
      "</figure>",
    ].join("\n");
    assert.equal(html, expected);
    assert.equal(html.includes("Doc Title NOT-IN-HTML"), false);
  });

  test("cause: aria-label fallback only when caption is absent; figure id optional", () => {
    const withoutCaption = renderNormalized(doc([causeFigure()]));
    assert.ok(
      withoutCaption.startsWith(
        '<figure class="kx-motion kx-motion--cause"',
      ),
    );
    assert.ok(
      withoutCaption.includes(
        'aria-label="Cause explanation: Alpha → Beta"',
      ),
    );
    assert.equal(withoutCaption.includes("<figcaption"), false);

    const withCaption = renderNormalized(
      doc([causeFigure({ caption: "Explain it" })]),
    );
    assert.equal(withCaption.includes("aria-label="), false);
    assert.ok(withCaption.includes('<figcaption class="kx-caption">Explain it</figcaption>'));

    const withId = renderNormalized(doc([causeFigure({ id: "fig-1" })]));
    assert.ok(
      withId.startsWith(
        '<figure id="fig-1" class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1100" aria-label="Cause explanation: Alpha → Beta">',
      ),
    );
  });

  test("flow: exact canonical structure with via list", () => {
    const spec = doc([
      flowFigure({ caption: "Flow caption", duration: 1200 }),
    ]);
    const html = renderNormalized(spec);
    const expected = [
      '<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="a" data-kx-via="b,c" data-kx-to="d" data-kx-duration="1200">',
      '<div class="kx-motion-stage">',
      '  <div class="kx-node kx-node--source" id="a"><span class="kx-node-title">Alpha</span></div>',
      '  <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '  <div class="kx-node kx-node--via" id="b"><span class="kx-node-title">Bravo</span></div>',
      '  <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '  <div class="kx-node kx-node--via" id="c"><span class="kx-node-title">Charlie</span></div>',
      '  <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '  <div class="kx-node kx-node--target" id="d"><span class="kx-node-title">Delta</span></div>',
      "</div>",
      '  <figcaption class="kx-caption">Flow caption</figcaption>',
      "</figure>",
    ].join("\n");
    assert.equal(html, expected);
  });

  test("flow: omits data-kx-via and via nodes when via is absent", () => {
    const spec = doc([
      {
        primitive: "flow",
        from: "a",
        to: "b",
        nodes: causeFigure().nodes,
      },
    ]);
    const html = renderNormalized(spec);
    assert.equal(html.includes("data-kx-via"), false);
    assert.equal(html.includes("kx-node--via"), false);
    assert.equal((html.match(/kx-node-arrow/g) || []).length, 1);
    assert.ok(
      html.includes(
        '<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="a" data-kx-to="b" data-kx-duration="1100" aria-label="Flow explanation: Alpha → Beta">',
      ),
    );
  });

  test("aggregate: exact canonical structure and attributes", () => {
    const spec = doc([aggregateFigure({ caption: "Agg caption" })]);
    const html = renderNormalized(spec);
    const expected = [
      '<figure class="kx-motion kx-motion--aggregate" data-kx="aggregate" data-kx-inputs="a,b" data-kx-target="t" data-kx-duration="1100">',
      '<div class="kx-motion-stage kx-motion-stage--aggregate">',
      '  <div class="kx-inputs">',
      '    <div class="kx-node kx-node--input" id="a"><span class="kx-node-title">Alpha</span></div>',
      '    <div class="kx-node kx-node--input" id="b"><span class="kx-node-title">Beta</span></div>',
      "  </div>",
      '  <span class="kx-node-arrow" aria-hidden="true">→</span>',
      '  <div class="kx-node kx-node--target" id="t"><span class="kx-node-title">Total</span></div>',
      "</div>",
      '  <figcaption class="kx-caption">Agg caption</figcaption>',
      "</figure>",
    ].join("\n");
    assert.equal(html, expected);
  });

  test("aggregate: aria-label lists input titles plus target title", () => {
    const html = renderNormalized(doc([aggregateFigure()]));
    assert.ok(
      html.includes(
        'aria-label="Aggregate explanation: Alpha + Beta → Total"',
      ),
    );
  });

  test("data-kx-duration is always the effective duration", () => {
    for (const [duration, expected] of [
      [undefined, "1100"],
      [100, "100"],
      [10000, "10000"],
    ]) {
      const figure = causeFigure();
      if (duration !== undefined) figure.duration = duration;
      const html = renderNormalized(doc([figure]));
      assert.ok(
        html.includes(`data-kx-duration="${expected}"`),
        `expected duration ${expected} in ${html}`,
      );
    }
  });

  test("omits the note span and figcaption when those fields are absent", () => {
    const html = renderNormalized(doc([causeFigure()]));
    assert.equal(html.includes("kx-node-note"), false);
    assert.equal(html.includes("<figcaption"), false);
  });

  test("escapes hostile text in node titles, notes, captions, and aria-labels", () => {
    const spec = doc([
      causeFigure({
        caption: "<cap> & \"q\" 'z'",
        nodes: [
          {
            id: "a",
            title: '<script>alert("x")</script>',
            note: "a & <b> \"c\" 'd'",
          },
          { id: "b", title: "Beta" },
        ],
      }),
    ]);
    const html = renderNormalized(spec);
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<b>"), false);
    assert.equal(html.includes("<cap>"), false);
    assert.ok(
      html.includes(
        "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
      ),
    );
    assert.ok(
      html.includes("a &amp; &lt;b&gt; &quot;c&quot; &#39;d&#39;"),
    );
    assert.ok(
      html.includes("&lt;cap&gt; &amp; &quot;q&quot; &#39;z&#39;"),
    );

    const attrSpec = doc([
      causeFigure({
        nodes: [
          { id: "a", title: 'A & "B"' },
          { id: "b", title: "Beta" },
        ],
      }),
    ]);
    const attrHtml = renderNormalized(attrSpec);
    assert.ok(
      attrHtml.includes(
        'aria-label="Cause explanation: A &amp; &quot;B&quot; → Beta"',
      ),
    );
  });

  test("multiple figures are joined with a newline and have no nested data-kx", () => {
    const spec = distinctDoc();
    const html = renderNormalized(spec);
    assert.equal((html.match(/<figure /g) || []).length, 3);
    assert.equal((html.match(/<\/figure>/g) || []).length, 3);
    assert.equal((html.match(/data-kx="/g) || []).length, 3);
    assert.equal(
      /<(div|span|figcaption|section|article)[^>]*data-kx=/.test(html),
      false,
    );
    const figures = spec.figures.map((figure) =>
      renderFigure(normalizeDocument(spec).figures.find((item) => item.id === figure.id)),
    );
    assert.equal(html, figures.join("\n"));
  });

  test("escapes all five HTML special characters", () => {
    assert.equal(
      escapeHtml("& < > \" '"),
      "&amp; &lt; &gt; &quot; &#39;",
    );
  });

  test("orderedNodes returns the semantic path order per primitive", () => {
    assert.deepEqual(
      orderedNodes(normalizeDocument(doc([causeFigure()])).figures[0]).map(
        (node) => node.id,
      ),
      ["a", "b"],
    );
    assert.deepEqual(
      orderedNodes(normalizeDocument(doc([flowFigure()])).figures[0]).map(
        (node) => node.id,
      ),
      ["a", "b", "c", "d"],
    );
    assert.deepEqual(
      orderedNodes(
        normalizeDocument(doc([aggregateFigure()])).figures[0],
      ).map((node) => node.id),
      ["a", "b", "t"],
    );
  });
});

// ---------------------------------------------------------------------------
// Markdown compilation
// ---------------------------------------------------------------------------

describe("markdown: compileMarkdown", () => {
  test("replaces multiple kx blocks while preserving surrounding Markdown", () => {
    const first = doc([causeFigure({ caption: "First caption" })], {
      title: "First",
    });
    const second = doc([flowFigure({ caption: "Second caption" })], {
      title: "Second",
    });
    const markdown = [
      "# Intro",
      "",
      fence(first),
      "",
      "Between *text*",
      "",
      fence(second),
      "",
      "Outro",
    ].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.equal(result.html.includes("```"), false);
    assert.equal(result.html.includes("kx\n"), false);
    assert.ok(result.html.includes("# Intro"));
    assert.ok(result.html.includes("Between *text*"));
    assert.ok(result.html.includes("Outro"));
    assert.ok(result.html.includes(renderNormalized(first)));
    assert.ok(result.html.includes(renderNormalized(second)));
    assert.ok(result.html.includes("\n\n<figure"));
    assert.ok(result.html.includes("</figure>\n\n"));
  });

  test("supports a single block containing multiple figures", () => {
    const markdown = ["Before", "", fence(distinctDoc()), "", "After"].join(
      "\n",
    );
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, true);
    assert.equal((result.html.match(/<figure /g) || []).length, 3);
    assert.equal(result.html.includes("```"), false);
    assert.ok(result.html.includes("Before"));
    assert.ok(result.html.includes("After"));
  });

  test("invalid JSON is atomic and reported at /fences/<index>", () => {
    const valid = doc([causeFigure()]);
    const markdown = [
      "Start",
      "",
      fence(valid),
      "",
      "```kx",
      "{not valid json}",
      "```",
      "",
      "End",
    ].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    const error = assertError(result, "E_INVALID_JSON", "/fences/1");
    assert.match(error.path, /fences/i);
    assert.match(JSON.stringify(error), /fences/i);
  });

  test("invalid specs are atomic with prefixed error paths", () => {
    const invalid = { title: "", figures: [causeFigure()] };
    const markdown = ["Intro", "", fence(invalid), "", "Outro"].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_REQUIRED", "/fences/0/title");
  });

  test("collects errors from all invalid blocks together", () => {
    const invalidSpec = { title: "", figures: [causeFigure()] };
    const markdown = [
      fence(invalidSpec),
      "",
      "```kx",
      "[1, 2,]",
      "```",
    ].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_REQUIRED", "/fences/0/title");
    assertError(result, "E_INVALID_JSON", "/fences/1");
  });

  test("returns E_NO_KX_BLOCK when there is no kx fence", () => {
    for (const markdown of [
      "# Just prose\n\n```js\nconsole.log(1);\n```\n",
      "~~~kx\n{\"title\":\"T\"}\n~~~\n",
      "```kx extra\n{}\n```\n",
      "",
    ]) {
      const result = compileMarkdown(markdown);
      assert.equal(result.ok, false);
      assert.equal(result.html, markdown);
      assertError(result, "E_NO_KX_BLOCK", "/");
    }
  });

  test("returns E_TYPE for non-string input", () => {
    for (const value of [42, null, undefined, [], {}]) {
      const result = compileMarkdown(value);
      assert.equal(result.ok, false);
      assert.equal(result.html, "");
      assertError(result, "E_TYPE", "/");
    }
  });

  test("rejects an unclosed fence", () => {
    const markdown = "```kx\n" + JSON.stringify(doc([causeFigure()])) + "\n";
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_INVALID_JSON", "/fences/0");
  });

  test("rejects an unclosed fence after a valid block atomically", () => {
    const markdown = [
      fence(doc([causeFigure()])),
      "",
      "```kx",
      JSON.stringify(doc([causeFigure()])),
    ].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_INVALID_JSON", "/fences/1");
  });

  test("handles CRLF line endings reasonably", () => {
    const markdown = [
      "Intro",
      "",
      "```kx",
      JSON.stringify(doc([causeFigure()])),
      "```",
      "",
      "Outro",
    ].join("\r\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, true);
    assert.equal(result.errors.length, 0);
    assert.ok(result.html.includes("Intro\r\n"));
    assert.ok(result.html.includes("\r\nOutro"));
    assert.ok(result.html.includes("\r\n<figure "));
    assert.ok(result.html.includes("<figcaption") || result.html.includes("</figure>"));
    assert.equal(result.html.includes("```"), false);
    assert.equal(/(^|[^\r])\n/.test(result.html), false);
  });

  test("accepts trailing whitespace after the opening fence", () => {
    const markdown =
      "```kx   \n" + JSON.stringify(doc([causeFigure()])) + "\n```\n";
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, true);
    assert.ok(result.html.includes("<figure "));
  });

  test("rejects trailing commas inside the JSON block", () => {
    const markdown = [
      "```kx",
      '{"title":"T","figures":[],}',
      "```",
    ].join("\n");
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_INVALID_JSON", "/fences/0");
  });

  test("enforces the 1 MB Markdown limit", () => {
    const markdown = "a".repeat(1_000_001);
    const result = compileMarkdown(markdown);
    assert.equal(result.ok, false);
    assert.equal(result.html, markdown);
    assertError(result, "E_LIMIT", "/");
  });
});

// ---------------------------------------------------------------------------
// HTML import
// ---------------------------------------------------------------------------

describe("html import: round-trips and model errors", () => {
  test("round-trips normalized cause documents", () => {
    const spec = {
      title: "  Cause Doc  ",
      description: "  Why  ",
      figures: [
        causeFigure({
          id: "fig-cause",
          caption: "  Cause caption  ",
          duration: 1200,
          nodes: [
            { id: "b", title: "  Beta  ", note: " note " },
            { id: "a", title: "Alpha" },
          ],
        }),
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
  });

  test("round-trips normalized flow documents with via", () => {
    const spec = {
      title: "Flow Doc",
      figures: [
        flowFigure({
          id: "fig-flow",
          caption: "Flow caption",
          duration: 900,
          nodes: [
            { id: "a", title: "Alpha", note: "start" },
            { id: "c", title: "Charlie" },
            { id: "b", title: "Bravo" },
            { id: "d", title: "Delta", note: "end" },
          ],
        }),
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
    assert.deepEqual(result.document.figures[0].via, ["b", "c"]);
  });

  test("round-trips a flow figure without via", () => {
    const spec = {
      title: "No Via",
      figures: [
        {
          primitive: "flow",
          from: "a",
          to: "b",
          nodes: [
            { id: "a", title: "Alpha", note: "start" },
            { id: "b", title: "Beta", note: "end" },
          ],
        },
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal("via" in result.document.figures[0], false);
    assert.equal(renderDocumentHtml(result.document), html);
  });

  test("round-trips normalized aggregate documents with inputs", () => {
    const spec = {
      title: "Aggregate Doc",
      figures: [
        aggregateFigure({
          caption: "Aggregate caption",
          nodes: [
            { id: "a", title: "Alpha", note: "alpha note" },
            { id: "b", title: "Beta" },
            { id: "t", title: "Total" },
          ],
        }),
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
    assert.deepEqual(result.document.figures[0].inputs, ["a", "b"]);
  });

  test("round-trips a multi-figure document with title, description, notes, captions, and IDs", () => {
    const spec = distinctDoc({
      figures: distinctDoc().figures.map((figure, index) => ({
        ...figure,
        caption: `Caption ${index}`,
      })),
    });
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
  });

  test("round-trips escaped text through HTML escaping and decoding", () => {
    const spec = {
      title: 'Title & <doc> "q" \'z\'',
      figures: [
        causeFigure({
          caption: 'Caption <b> & "q" \'z\'',
          nodes: [
            { id: "a", title: "1 < 2 & 3 > 2", note: 'Use "x" & \'y\'' },
            { id: "b", title: "Beta" },
          ],
        }),
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
  });

  test("preserves figure ids when present and omits them when absent", () => {
    const withId =
      '<figure id="fig-x" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1100">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    const withResult = importMotionHtml(withId, { title: "T" });
    assert.equal(withResult.ok, true);
    assert.equal(withResult.document.figures[0].id, "fig-x");

    const withoutId = withId.replace(' id="fig-x"', "");
    const withoutResult = importMotionHtml(withoutId, { title: "T" });
    assert.equal(withoutResult.ok, true);
    assert.equal("id" in withoutResult.document.figures[0], false);
  });

  test("defaults duration to 1100 when data-kx-duration is omitted", () => {
    const html = renderNormalized(doc([causeFigure()])).replace(
      /\sdata-kx-duration="[^"]*"/,
      "",
    );
    assert.equal(html.includes("data-kx-duration"), false);
    const result = importMotionHtml(html, { title: "T" });
    assert.equal(result.ok, true);
    assert.equal(result.document.figures[0].duration, 1100);
  });

  test("preserves note, caption, via, and inputs through import", () => {
    const html = renderNormalized(distinctDoc());
    const result = importMotionHtml(html, {
      title: "Three Primitives",
      description: "Cause, flow, and aggregate together.",
    });
    assert.equal(result.ok, true);
    const [cause, flow, aggregate] = result.document.figures;
    assert.equal(cause.caption, undefined);
    assert.deepEqual(cause.nodes[0], {
      id: "ca",
      title: "Cause A",
      note: "cause note",
    });
    assert.deepEqual(flow.via, ["fb", "fc"]);
    assert.equal(flow.nodes.find((node) => node.id === "fc").note, "flow note");
    assert.deepEqual(aggregate.inputs, ["ga", "gb"]);
    assert.equal(
      aggregate.nodes.find((node) => node.id === "gb").note,
      "agg note",
    );
  });

  test("preserves internal whitespace in a canonical round-trip", () => {
    const spec = {
      title: "Spaced  Title",
      description: "A  B",
      figures: [
        causeFigure({
          caption: "C  D",
          nodes: [
            { id: "a", title: "Alpha  Two", note: "Note   three" },
            { id: "b", title: "Beta" },
          ],
        }),
      ],
    };
    const { normalized, html, result } = importRoundTrip(spec);
    assert.equal(result.ok, true);
    assert.deepEqual(result.document, normalized);
    assert.equal(renderDocumentHtml(result.document), html);
  });
});

describe("html import: structural and validation errors", () => {
  test("rejects nested [data-kx] containers with E_NESTED_FIGURE", () => {
    const html =
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="b">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      '<div data-kx="flow" data-kx-from="a" data-kx-to="b"></div>' +
      "</figure>";
    const result = importMotionHtml(html, { title: "T" });
    assert.equal(result.ok, false);
    assertError(result, "E_NESTED_FIGURE", "/figures/0");
  });

  test("rejects non-motion HTML with E_INVALID_HTML", () => {
    for (const html of [
      "<p>hello</p>",
      "<html><body><h1>No motion here</h1></body></html>",
      "&lt;figure data-kx=\"cause\"&gt;",
      "",
    ]) {
      const result = importMotionHtml(html, { title: "T" });
      assert.equal(result.ok, false);
      assert.equal(result.document, null);
      assertError(result, "E_INVALID_HTML", "/");
    }
  });

  test("reports duplicate IDs inside a figure", () => {
    const html =
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="b">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      '<div id="a"><span class="kx-node-title">A2</span></div>' +
      "</figure>";
    const result = importMotionHtml(html, { title: "T" });
    assert.equal(result.ok, false);
    const error = assertError(result, "E_DUPLICATE_ID");
    assert.ok(error.path.startsWith("/figures/0"));
    assert.deepEqual(
      result.document.figures[0].nodes.map((node) => node.id),
      ["a", "b"],
    );
  });

  test("reports dangling references from HTML attributes", () => {
    const cause =
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="missing">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(cause, { title: "T" }),
      "E_DANGLING_REF",
      "/figures/0/to",
    );

    const flow =
      '<figure data-kx="flow" data-kx-from="a" data-kx-via="b,missing" data-kx-to="d">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      '<div id="d"><span class="kx-node-title">D</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(flow, { title: "T" }),
      "E_DANGLING_REF",
      "/figures/0/via/1",
    );

    const aggregateInputs =
      '<figure data-kx="aggregate" data-kx-inputs="a,missing" data-kx-target="t">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="t"><span class="kx-node-title">T</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(aggregateInputs, { title: "T" }),
      "E_DANGLING_REF",
      "/figures/0/inputs/1",
    );

    const aggregateTarget =
      '<figure data-kx="aggregate" data-kx-inputs="a,b" data-kx-target="missing">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(aggregateTarget, { title: "T" }),
      "E_DANGLING_REF",
      "/figures/0/target",
    );
  });

  test("rejects unknown primitives from HTML", () => {
    const html =
      '<figure data-kx="sequence" data-kx-from="a" data-kx-to="b">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(html, { title: "T" }),
      "E_UNKNOWN_PRIMITIVE",
      "/figures/0/primitive",
    );
  });

  test("rejects an invalid HTML duration attribute", () => {
    const html =
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="fast">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    assertError(
      importMotionHtml(html, { title: "T" }),
      "E_DURATION_RANGE",
      "/figures/0/duration",
    );
  });

  test("rejects non-string and oversized HTML input", () => {
    const nonString = importMotionHtml(42);
    assert.equal(nonString.ok, false);
    assert.equal(nonString.document, null);
    assertError(nonString, "E_TYPE", "/");

    const oversized = importMotionHtml("a".repeat(1_000_001));
    assert.equal(oversized.ok, false);
    assert.equal(oversized.document, null);
    assertError(oversized, "E_LIMIT", "/");
  });
});

describe("html import: legacy markup, whitespace, and metadata", () => {
  test("imports legacy data-kx markup with multiline nodes and flow lists", () => {
    const html = `
      <figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="kx-expire" data-kx-to="kx-miss" data-kx-duration="1200">
        <div class="kx-motion-stage">
          <div class="kx-node kx-node--source" id="kx-expire">
            <span class="kx-node-title">One hot key expires</span>
            <span class="kx-node-note">The cached value is gone</span>
          </div>
          <div class="kx-node-arrow" aria-hidden="true">→</div>
          <div class="kx-node kx-node--target" id="kx-miss">
            <span class="kx-node-title">100,000 misses</span>
            <span class="kx-node-note">All racing to the database</span>
          </div>
        </div>
        <figcaption class="kx-caption">Cause caption</figcaption>
      </figure>
      <figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="f1" data-kx-via="f2 f3" data-kx-to="f4">
        <div class="kx-motion-stage kx-motion-stage--flow">
          <div class="kx-node kx-node--source" id="f1"><span class="kx-node-title">Request</span></div>
          <div class="kx-node kx-node--via" id="f2"><span class="kx-node-title">Cache</span></div>
          <div class="kx-node kx-node--via" id="f3"><span class="kx-node-title">App</span></div>
          <div class="kx-node kx-node--target" id="f4"><span class="kx-node-title">Database</span></div>
        </div>
      </figure>
    `;
    const result = importMotionHtml(html, { title: "Legacy" });
    assert.equal(result.ok, true);
    assert.equal(result.document.figures.length, 2);
    const [cause, flow] = result.document.figures;
    assert.equal(cause.duration, 1200);
    assert.equal(cause.caption, "Cause caption");
    assert.deepEqual(cause.nodes, [
      { id: "kx-expire", title: "One hot key expires", note: "The cached value is gone" },
      { id: "kx-miss", title: "100,000 misses", note: "All racing to the database" },
    ]);
    assert.deepEqual(flow.via, ["f2", "f3"]);
    assert.equal(flow.duration, 1100);
    assert.deepEqual(
      flow.nodes.map((node) => node.id),
      ["f1", "f2", "f3", "f4"],
    );
  });

  test("imports legacy .kx-node-meta note text", () => {
    const html = `
      <figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b">
        <div class="kx-motion-stage">
          <div class="kx-node kx-node--source" id="a">
            <span class="kx-node-title">One hot key expires</span>
            <span class="kx-node-meta">TTL reaches zero</span>
          </div>
          <div class="kx-node kx-node--target" id="b">
            <span class="kx-node-title">100,000 misses</span>
            <span class="kx-node-meta">all at the same instant</span>
          </div>
        </div>
      </figure>
    `;
    const result = importMotionHtml(html, { title: "Legacy" });
    assert.equal(result.ok, true);
    assert.equal(result.document.figures[0].nodes[0].note, "TTL reaches zero");
    assert.equal(
      result.document.figures[0].nodes[1].note,
      "all at the same instant",
    );
  });

  test("normalizes whitespace in imported titles, notes, and captions", () => {
    const html = `
      <figure data-kx="cause" data-kx-from="a" data-kx-to="b">
        <div id="a">
          <span class="kx-node-title">
            Alpha
            Beta
          </span>
          <span class="kx-node-note">  note
            here  </span>
        </div>
        <div id="b"><span class="kx-node-title">Beta</span></div>
        <figcaption>  Caption
          text </figcaption>
      </figure>
    `;
    const result = importMotionHtml(html, { title: "T" });
    assert.equal(result.ok, true);
    const figure = result.document.figures[0];
    assert.equal(figure.caption, "Caption text");
    assert.equal(figure.nodes[0].title, "Alpha Beta");
    assert.equal(figure.nodes[0].note, "note here");
  });

  test("uses options.title, then h1, then a default title; description is optional", () => {
    const html =
      "<h1>  Page <em>Title</em> </h1>" +
      '<figure data-kx="cause" data-kx-from="a" data-kx-to="b">' +
      '<div id="a"><span class="kx-node-title">A</span></div>' +
      '<div id="b"><span class="kx-node-title">B</span></div>' +
      "</figure>";
    const fromOption = importMotionHtml(html, {
      title: "  Option  ",
      description: "  Desc  ",
    });
    assert.equal(fromOption.ok, true);
    assert.equal(fromOption.document.title, "Option");
    assert.equal(fromOption.document.description, "Desc");

    const fromH1 = importMotionHtml(html);
    assert.equal(fromH1.ok, true);
    assert.equal(fromH1.document.title, "Page Title");
    assert.equal("description" in fromH1.document, false);

    const withoutH1 = html.replace(/<h1>.*<\/h1>/s, "");
    const fallback = importMotionHtml(withoutH1);
    assert.equal(fallback.ok, true);
    assert.equal(fallback.document.title, "Imported motion");

    const blankDescription = importMotionHtml(html, {
      title: "T",
      description: "   ",
    });
    assert.equal("description" in blankDescription.document, false);
  });
});
