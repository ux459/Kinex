/* Kinex explanation motion: document model, validation, normalization. */

export const SCHEMA_VERSION = 1;
export const PRIMITIVES = Object.freeze(["cause", "flow", "aggregate"]);
export const DEFAULT_DURATION = 1100;
export const MIN_DURATION = 100;
export const MAX_DURATION = 10000;
export const MAX_FIGURES = 12;
export const MAX_NODES = 12;
export const MAX_VIA = 8;
export const MAX_INPUTS = 8;
export const MAX_TITLE = 160;
export const MAX_DESCRIPTION = 600;
export const MAX_CAPTION = 500;
export const MAX_NODE_TITLE = 120;
export const MAX_NODE_NOTE = 240;
export const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
export const MARKDOWN_LIMIT = 1_000_000;
export const HTML_LIMIT = 1_000_000;

const DOC_FIELDS = ["schemaVersion", "title", "description", "figures"];
const FIGURE_COMMON = ["id", "primitive", "caption", "duration", "nodes"];
const REF_FIELDS = {
  cause: ["from", "to"],
  flow: ["from", "to", "via"],
  aggregate: ["inputs", "target"],
};
const ALL_REF_FIELDS = ["from", "to", "via", "inputs", "target"];
const NODE_FIELDS = ["id", "title", "note"];
const PRIMITIVE_LABEL = { cause: "Cause", flow: "Flow", aggregate: "Aggregate" };

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function pointerPart(key) {
  return String(key).replace(/~/g, "~0").replace(/\//g, "~1");
}

function textLength(value) {
  return String(value).trim().length;
}

function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortErrors(errors) {
  return errors
    .slice()
    .sort(
      (a, b) =>
        compareStrings(a.path, b.path) ||
        compareStrings(a.code, b.code) ||
        compareStrings(a.message, b.message),
    );
}

function uniqueErrors(errors) {
  const seen = new Set();
  const result = [];
  for (const error of errors) {
    const key = `${error.code}\u0000${error.path}\u0000${error.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(error);
  }
  return result;
}

function checkText(raw, key, path, errors, { required, min = 1, max }) {
  if (!has(raw, key)) {
    if (required) {
      errors.push({
        code: "E_REQUIRED",
        path: `${path}/${key}`,
        message: `${key} is required.`,
      });
    }
    return;
  }
  const value = raw[key];
  if (typeof value !== "string") {
    errors.push({
      code: "E_TYPE",
      path: `${path}/${key}`,
      message: `${key} must be a string.`,
    });
    return;
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    errors.push({
      code: "E_REQUIRED",
      path: `${path}/${key}`,
      message: `${key} must not be empty.`,
    });
    return;
  }
  if (typeof max === "number" && trimmed.length > max) {
    errors.push({
      code: "E_LIMIT",
      path: `${path}/${key}`,
      message: `${key} must be at most ${max} characters.`,
    });
  }
}

function readRef(raw, key, path, errors, required) {
  const fieldPath = `${path}/${key}`;
  if (!has(raw, key)) {
    if (required) {
      errors.push({
        code: "E_REQUIRED",
        path: fieldPath,
        message: `${key} is required for the ${raw.primitive} primitive.`,
      });
    }
    return null;
  }
  const value = raw[key];
  if (typeof value !== "string") {
    errors.push({
      code: "E_TYPE",
      path: fieldPath,
      message: `${key} must be a node id string.`,
    });
    return null;
  }
  if (!ID_PATTERN.test(value)) {
    errors.push({
      code: "E_INVALID_ID",
      path: fieldPath,
      message: `${key} must match ${ID_PATTERN}.`,
    });
    return null;
  }
  return value;
}

function readRefList(raw, key, path, errors) {
  const fieldPath = `${path}/${key}`;
  if (!has(raw, key)) {
    if (key === "inputs") {
      errors.push({
        code: "E_REQUIRED",
        path: fieldPath,
        message: "inputs is required for the aggregate primitive.",
      });
    }
    return null;
  }
  const list = raw[key];
  if (!Array.isArray(list)) {
    errors.push({
      code: "E_TYPE",
      path: fieldPath,
      message: `${key} must be an array of node ids.`,
    });
    return null;
  }
  if (key === "via" && list.length === 0) {
    errors.push({
      code: "E_VIA_INVALID",
      path: fieldPath,
      message: "via must contain at least one node id when present.",
    });
  }
  if (key === "inputs" && list.length < 2) {
    errors.push({
      code: "E_AGGREGATE_ARITY",
      path: fieldPath,
      message: "aggregate requires at least two inputs.",
    });
  }
  if (list.length > (key === "via" ? MAX_VIA : MAX_INPUTS)) {
    errors.push({
      code: "E_LIMIT",
      path: fieldPath,
      message: `${key} must contain at most ${key === "via" ? MAX_VIA : MAX_INPUTS} node ids.`,
    });
  }
  const values = [];
  const seen = new Set();
  list.forEach((entry, listIndex) => {
    const entryPath = `${fieldPath}/${listIndex}`;
    if (typeof entry !== "string") {
      errors.push({
        code: "E_TYPE",
        path: entryPath,
        message: `${key} entries must be node id strings.`,
      });
      return;
    }
    if (!ID_PATTERN.test(entry)) {
      errors.push({
        code: "E_INVALID_ID",
        path: entryPath,
        message: `${key} entries must match ${ID_PATTERN}.`,
      });
      return;
    }
    values.push(entry);
    if (seen.has(entry)) {
      errors.push({
        code: "E_DUPLICATE_REF",
        path: entryPath,
        message: `${key} repeats node id "${entry}".`,
      });
    }
    seen.add(entry);
  });
  return { values, seen };
}

function validateFigure(raw, figureIndex, seenIds, errors) {
  const basePath = `/figures/${figureIndex}`;
  if (!isObject(raw)) {
    errors.push({
      code: "E_TYPE",
      path: basePath,
      message: "Each figure must be an object.",
    });
    return;
  }

  const primitiveKnown = has(raw, "primitive");
  const primitive = raw.primitive;
  const primitiveValid = typeof primitive === "string" && PRIMITIVES.includes(primitive);
  if (!primitiveKnown) {
    errors.push({
      code: "E_REQUIRED",
      path: `${basePath}/primitive`,
      message: "primitive is required.",
    });
  } else if (!primitiveValid) {
    errors.push({
      code: "E_UNKNOWN_PRIMITIVE",
      path: `${basePath}/primitive`,
      message: 'primitive must be "cause", "flow", or "aggregate".',
    });
  }

  const allowed = new Set(FIGURE_COMMON);
  if (primitiveValid) {
    for (const key of REF_FIELDS[primitive]) allowed.add(key);
  } else {
    for (const key of ALL_REF_FIELDS) allowed.add(key);
  }
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      errors.push({
        code: "E_UNKNOWN_FIELD",
        path: `${basePath}/${pointerPart(key)}`,
        message: `Unknown figure field "${key}".`,
      });
    }
  }

  if (has(raw, "id")) {
    const value = raw.id;
    if (typeof value !== "string") {
      errors.push({
        code: "E_TYPE",
        path: `${basePath}/id`,
        message: "Figure id must be a string.",
      });
    } else if (!ID_PATTERN.test(value)) {
      errors.push({
        code: "E_INVALID_ID",
        path: `${basePath}/id`,
        message: `Figure id must match ${ID_PATTERN}.`,
      });
    } else if (seenIds.has(value)) {
      errors.push({
        code: "E_DUPLICATE_ID",
        path: `${basePath}/id`,
        message: `Duplicate id "${value}"; figure and node ids must be unique across the document.`,
      });
    } else {
      seenIds.add(value);
    }
  }

  checkText(raw, "caption", basePath, errors, {
    required: false,
    min: 1,
    max: MAX_CAPTION,
  });

  if (has(raw, "duration")) {
    const value = raw.duration;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < MIN_DURATION ||
      value > MAX_DURATION
    ) {
      errors.push({
        code: "E_DURATION_RANGE",
        path: `${basePath}/duration`,
        message: `duration must be a finite number between ${MIN_DURATION} and ${MAX_DURATION} milliseconds.`,
      });
    }
  }

  const localIds = new Set();
  let nodes = null;
  if (!has(raw, "nodes")) {
    errors.push({
      code: "E_REQUIRED",
      path: `${basePath}/nodes`,
      message: "nodes is required.",
    });
  } else if (!Array.isArray(raw.nodes)) {
    errors.push({
      code: "E_TYPE",
      path: `${basePath}/nodes`,
      message: "nodes must be an array.",
    });
  } else {
    nodes = raw.nodes;
    if (nodes.length < 2 || nodes.length > MAX_NODES) {
      errors.push({
        code: "E_LIMIT",
        path: `${basePath}/nodes`,
        message: `nodes must contain 2 to ${MAX_NODES} entries.`,
      });
    }
    nodes.forEach((node, nodeIndex) => {
      const nodePath = `${basePath}/nodes/${nodeIndex}`;
      if (!isObject(node)) {
        errors.push({
          code: "E_TYPE",
          path: nodePath,
          message: "Each node must be an object.",
        });
        return;
      }
      for (const key of Object.keys(node)) {
        if (!NODE_FIELDS.includes(key)) {
          errors.push({
            code: "E_UNKNOWN_FIELD",
            path: `${nodePath}/${pointerPart(key)}`,
            message: `Unknown node field "${key}".`,
          });
        }
      }
      if (!has(node, "id")) {
        errors.push({
          code: "E_REQUIRED",
          path: `${nodePath}/id`,
          message: "Node id is required.",
        });
      } else if (typeof node.id !== "string") {
        errors.push({
          code: "E_TYPE",
          path: `${nodePath}/id`,
          message: "Node id must be a string.",
        });
      } else if (!ID_PATTERN.test(node.id)) {
        errors.push({
          code: "E_INVALID_ID",
          path: `${nodePath}/id`,
          message: `Node id must match ${ID_PATTERN}.`,
        });
      } else if (seenIds.has(node.id)) {
        errors.push({
          code: "E_DUPLICATE_ID",
          path: `${nodePath}/id`,
          message: `Duplicate id "${node.id}"; figure and node ids must be unique across the document.`,
        });
      } else {
        seenIds.add(node.id);
        localIds.add(node.id);
      }
      checkText(node, "title", nodePath, errors, {
        required: true,
        min: 1,
        max: MAX_NODE_TITLE,
      });
      checkText(node, "note", nodePath, errors, {
        required: false,
        min: 1,
        max: MAX_NODE_NOTE,
      });
    });
  }

  if (!primitiveValid) return;

  const referenced = new Set();
  const addDangling = (id, path) => {
    if (!id) return;
    referenced.add(id);
    if (!localIds.has(id)) {
      errors.push({
        code: "E_DANGLING_REF",
        path,
        message: `Reference "${id}" does not name a node in this figure.`,
      });
    }
  };

  if (primitive === "cause" || primitive === "flow") {
    const from = readRef(raw, "from", basePath, errors, true);
    const to = readRef(raw, "to", basePath, errors, true);
    addDangling(from, `${basePath}/from`);
    addDangling(to, `${basePath}/to`);
    if (from && to && from === to) {
      errors.push({
        code: "E_SELF_REF",
        path: `${basePath}/to`,
        message: "from and to must name different nodes.",
      });
    }
    if (primitive === "flow" && has(raw, "via")) {
      const via = readRefList(raw, "via", basePath, errors);
      if (via) {
        via.values.forEach((id, listIndex) => {
          const path = `${basePath}/via/${listIndex}`;
          addDangling(id, path);
          if (from && id === from) {
            errors.push({
              code: "E_VIA_INVALID",
              path,
              message: "via must not include the from node.",
            });
          }
          if (to && id === to) {
            errors.push({
              code: "E_VIA_INVALID",
              path,
              message: "via must not include the to node.",
            });
          }
        });
      }
    }
  } else {
    const inputs = readRefList(raw, "inputs", basePath, errors);
    const target = readRef(raw, "target", basePath, errors, true);
    addDangling(target, `${basePath}/target`);
    if (inputs) {
      inputs.values.forEach((id, listIndex) => {
        const path = `${basePath}/inputs/${listIndex}`;
        addDangling(id, path);
        if (target && id === target) {
          errors.push({
            code: "E_VIA_INVALID",
            path,
            message: "target must not also be listed in inputs.",
          });
        }
      });
    }
  }

  if (nodes) {
    nodes.forEach((node, nodeIndex) => {
      if (!isObject(node) || typeof node.id !== "string") return;
      if (!ID_PATTERN.test(node.id)) return;
      if (!referenced.has(node.id)) {
        errors.push({
          code: "E_UNUSED_NODE",
          path: `${basePath}/nodes/${nodeIndex}`,
          message: `Node "${node.id}" is not used by this figure's references.`,
        });
      }
    });
  }
}

export function validateDocument(spec) {
  const errors = [];
  if (!isObject(spec)) {
    errors.push({
      code: "E_NOT_OBJECT",
      path: "",
      message: "The motion document must be a JSON object.",
    });
    return { ok: false, errors };
  }

  for (const key of Object.keys(spec)) {
    if (!DOC_FIELDS.includes(key)) {
      errors.push({
        code: "E_UNKNOWN_FIELD",
        path: `/${pointerPart(key)}`,
        message: `Unknown document field "${key}".`,
      });
    }
  }

  if (has(spec, "schemaVersion") && spec.schemaVersion !== SCHEMA_VERSION) {
    errors.push({
      code: "E_UNSUPPORTED_VERSION",
      path: "/schemaVersion",
      message: `schemaVersion must be ${SCHEMA_VERSION}.`,
    });
  }

  checkText(spec, "title", "", errors, {
    required: true,
    min: 1,
    max: MAX_TITLE,
  });
  checkText(spec, "description", "", errors, {
    required: false,
    min: 1,
    max: MAX_DESCRIPTION,
  });

  const seenIds = new Set();
  if (!has(spec, "figures")) {
    errors.push({
      code: "E_REQUIRED",
      path: "/figures",
      message: "figures is required.",
    });
  } else if (!Array.isArray(spec.figures)) {
    errors.push({
      code: "E_TYPE",
      path: "/figures",
      message: "figures must be an array.",
    });
  } else {
    if (spec.figures.length < 1) {
      errors.push({
        code: "E_REQUIRED",
        path: "/figures",
        message: "figures must contain at least one entry.",
      });
    } else if (spec.figures.length > MAX_FIGURES) {
      errors.push({
        code: "E_LIMIT",
        path: "/figures",
        message: `figures must contain at most ${MAX_FIGURES} entries.`,
      });
    }
    spec.figures.forEach((figure, index) =>
      validateFigure(figure, index, seenIds, errors),
    );
  }

  const sorted = sortErrors(uniqueErrors(errors));
  return { ok: sorted.length === 0, errors: sorted };
}

export const validateSpec = validateDocument;

function normalizeText(value) {
  return String(value).trim();
}

export function normalizeDocument(spec) {
  const result = validateDocument(spec);
  if (!result.ok) {
    const error = new Error("Invalid Kinex motion document");
    error.code = "E_INVALID_DOCUMENT";
    error.errors = result.errors;
    throw error;
  }
  const document = { schemaVersion: SCHEMA_VERSION, title: normalizeText(spec.title) };
  if (has(spec, "description")) document.description = normalizeText(spec.description);
  document.figures = spec.figures.map((figure) => {
    const byId = new Map(figure.nodes.map((node) => [node.id, node]));
    const order = [];
    if (figure.primitive === "cause") {
      order.push(figure.from, figure.to);
    } else if (figure.primitive === "flow") {
      order.push(figure.from, ...(figure.via || []), figure.to);
    } else {
      order.push(...figure.inputs, figure.target);
    }
    const nodes = order.map((id) => {
      const source = byId.get(id);
      const node = { id: source.id, title: normalizeText(source.title) };
      if (has(source, "note")) node.note = normalizeText(source.note);
      return node;
    });
    const normalized = { primitive: figure.primitive };
    if (has(figure, "id")) normalized.id = figure.id;
    if (has(figure, "caption")) normalized.caption = normalizeText(figure.caption);
    normalized.duration =
      typeof figure.duration === "number" ? figure.duration : DEFAULT_DURATION;
    if (figure.primitive === "cause") {
      normalized.from = figure.from;
      normalized.to = figure.to;
    } else if (figure.primitive === "flow") {
      normalized.from = figure.from;
      if (has(figure, "via")) normalized.via = figure.via.slice();
      normalized.to = figure.to;
    } else {
      normalized.inputs = figure.inputs.slice();
      normalized.target = figure.target;
    }
    normalized.nodes = nodes;
    return normalized;
  });
  return document;
}

export function primitiveLabel(primitive) {
  return PRIMITIVE_LABEL[primitive] || primitive;
}

export function figureLabel(figure) {
  const nodes = new Map(figure.nodes.map((node) => [node.id, node]));
  const title = (id) => (nodes.get(id)?.title ?? id);
  let claim;
  if (figure.primitive === "cause") {
    claim = `${title(figure.from)} → ${title(figure.to)}`;
  } else if (figure.primitive === "flow") {
    claim = [figure.from, ...(figure.via || []), figure.to].map(title).join(" → ");
  } else {
    claim = `${figure.inputs.map(title).join(" + ")} → ${title(figure.target)}`;
  }
  return `${primitiveLabel(figure.primitive)} explanation: ${claim}`;
}
