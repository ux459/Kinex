/* Kinex motion AI adapter: fixture evaluation and MCP stdio server. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeDocument, validateDocument } from "../core/model.js";
import { renderDocumentHtml } from "../core/render.js";
import { exportMotion } from "../export/index.js";
import { validateAgainstSchema } from "./schema-check.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(HERE, "schema", "motion-spec.schema.json");
const EXPORT_FORMATS = ["html", "svg", "embed"];
const MAX_FRAME_BYTES = 4 * 1024 * 1024;

let cachedSchema = null;

function loadSchema() {
  if (cachedSchema === null) {
    cachedSchema = JSON.parse(fs.readFileSync(SCHEMA_PATH, "utf8"));
  }
  return cachedSchema;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function compileSpec(spec) {
  const validation = validateDocument(spec);
  if (!validation.ok) {
    return { ok: false, html: "", errors: validation.errors };
  }
  return { ok: true, html: renderDocumentHtml(normalizeDocument(spec)), errors: [] };
}

function emptyExports() {
  return { html: false, svg: false, embed: false };
}

function failedCase(file, name, message) {
  return {
    file,
    name,
    valid: false,
    passed: false,
    semanticOk: false,
    schemaOk: false,
    errors: [{ code: "E_BAD_FIXTURE", path: "", message }],
    schemaErrors: [],
    compileOk: false,
    exports: emptyExports(),
  };
}

async function evaluateCase(schema, dir, file) {
  const baseName = file.replace(/\.json$/, "");
  let text;
  try {
    text = await fs.promises.readFile(path.join(dir, file), "utf8");
  } catch (error) {
    return failedCase(file, baseName, `Cannot read fixture: ${error?.message ?? String(error)}`);
  }
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch (error) {
    return failedCase(file, baseName, `Invalid fixture JSON: ${error?.message ?? String(error)}`);
  }
  if (!isPlainObject(envelope)) {
    return failedCase(file, baseName, "Fixture must be a JSON object envelope.");
  }

  const valid = envelope.valid === true;
  const name = typeof envelope.name === "string" && envelope.name.length > 0 ? envelope.name : baseName;
  const expectedError = typeof envelope.expectedError === "string" ? envelope.expectedError : undefined;
  const expectedSchemaError = envelope.expectedSchemaError === true;
  const spec = envelope.spec;

  let validation;
  try {
    validation = validateDocument(spec);
  } catch (error) {
    validation = {
      ok: false,
      errors: [{ code: "E_BAD_FIXTURE", path: "", message: `Validator failed: ${error?.message ?? String(error)}` }],
    };
  }
  const semanticOk = validation.ok === true;
  const errors = Array.isArray(validation.errors) ? validation.errors : [];

  let schemaResult;
  try {
    schemaResult = validateAgainstSchema(schema, spec);
  } catch (error) {
    schemaResult = {
      ok: false,
      errors: [{ path: "", message: `Schema check failed: ${error?.message ?? String(error)}` }],
    };
  }
  const schemaOk = schemaResult.ok === true;
  const schemaErrors = Array.isArray(schemaResult.errors) ? schemaResult.errors : [];

  const entry = {
    file,
    name,
    valid,
    passed: false,
    ...(expectedError !== undefined ? { expectedError } : {}),
    ...(expectedSchemaError ? { expectedSchemaError: true } : {}),
    semanticOk,
    schemaOk,
    errors,
    schemaErrors,
    compileOk: false,
    exports: emptyExports(),
  };

  if (valid) {
    let compiled;
    try {
      compiled = compileSpec(spec);
    } catch (error) {
      compiled = { ok: false, errors: [{ code: "E_BAD_FIXTURE", path: "", message: String(error) }] };
    }
    entry.compileOk = compiled.ok === true;

    const sizes = {};
    let exportsOk = true;
    for (const format of EXPORT_FORMATS) {
      let exported;
      try {
        exported = exportMotion(spec, { format });
      } catch (error) {
        exported = { ok: false, output: "", errors: [{ code: "E_EXPORT", path: "", message: String(error) }] };
      }
      const ok = exported?.ok === true && typeof exported.output === "string" && exported.output.length > 0;
      entry.exports[format] = ok;
      if (ok) sizes[format] = Buffer.byteLength(exported.output, "utf8");
      if (!ok) exportsOk = false;
    }
    entry.sizes = sizes;
    entry.passed = semanticOk && schemaOk && entry.compileOk && exportsOk;
  } else {
    const semanticCodes = errors.map((error) => error?.code).filter((code) => typeof code === "string");
    entry.passed =
      (!semanticOk || !schemaOk) &&
      (expectedError === undefined || semanticCodes.includes(expectedError)) &&
      (!expectedSchemaError || !schemaOk);
  }

  return entry;
}

/**
 * Evaluate every golden fixture in a directory.
 * @param {string} dir
 * @returns {Promise<{ok: boolean, total: number, passed: number, failed: number, cases: object[], error?: string}>}
 */
export async function evaluateFixtures(dir) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir);
  } catch (error) {
    return {
      ok: false,
      total: 0,
      passed: 0,
      failed: 0,
      cases: [],
      error: `Cannot read fixtures directory: ${error?.message ?? String(error)}`,
    };
  }
  let schema;
  try {
    schema = loadSchema();
  } catch (error) {
    return {
      ok: false,
      total: 0,
      passed: 0,
      failed: 0,
      cases: [],
      error: `Cannot load schema: ${error?.message ?? String(error)}`,
    };
  }

  const files = entries.filter((entry) => entry.endsWith(".json")).sort();
  const cases = [];
  for (const file of files) {
    let entry;
    try {
      entry = await evaluateCase(schema, dir, file);
    } catch (error) {
      entry = failedCase(file, file.replace(/\.json$/, ""), `Fixture evaluation failed: ${error?.message ?? String(error)}`);
    }
    cases.push(entry);
  }
  const total = cases.length;
  const passed = cases.filter((entry) => entry.passed).length;
  const failed = total - passed;
  return { ok: total > 0 && failed === 0, total, passed, failed, cases };
}

/* ----------------------------- MCP handler ----------------------------- */

const SPEC_DESCRIPTION =
  "Kinex Motion Document: { schemaVersion?: 1, title, description?, figures: [...] } with 1-12 figures. Each figure uses primitive cause, flow, or aggregate, has 2-12 nodes, and requires a caption (1-500 chars) stating the explanatory claim. Bounds: title 1-160, description 1-600, node title 1-120, note 1-240, duration 100-10000 ms.";

const TOOLS = [
  {
    name: "kinex_motion_validate",
    description:
      "Validate a Kinex explanation motion document. Returns JSON { ok, errors } with stable error codes and JSON Pointer paths. Semantic validation failures are normal tool results with isError true.",
    inputSchema: {
      type: "object",
      properties: {
        spec: { type: "object", description: SPEC_DESCRIPTION },
      },
      required: ["spec"],
      additionalProperties: false,
    },
  },
  {
    name: "kinex_motion_compile",
    description:
      "Compile a Kinex motion document to its canonical data-kx HTML fragment. Returns the HTML text on success, or JSON validation errors with isError true.",
    inputSchema: {
      type: "object",
      properties: {
        spec: { type: "object", description: SPEC_DESCRIPTION },
      },
      required: ["spec"],
      additionalProperties: false,
    },
  },
  {
    name: "kinex_motion_export",
    description:
      "Export a Kinex motion document as an offline artifact: html (standalone page), svg (JavaScript-free animated SVG), or embed (embeddable HTML snippet). Returns the artifact text on success, or JSON errors with isError true.",
    inputSchema: {
      type: "object",
      properties: {
        spec: { type: "object", description: SPEC_DESCRIPTION },
        format: {
          type: "string",
          enum: ["html", "svg", "embed"],
          description: "Target artifact format: html, svg, or embed.",
        },
      },
      required: ["spec", "format"],
      additionalProperties: false,
    },
  },
];

function successResponse(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function errorResponse(id, code, message) {
  return { jsonrpc: "2.0", id: id === undefined ? null : id, error: { code, message } };
}

function isValidId(id) {
  return id === null || typeof id === "string" || (typeof id === "number" && Number.isFinite(id));
}

function toolResult(text, isError) {
  return { content: [{ type: "text", text }], isError };
}

function runTool(name, args) {
  const spec = args.spec;
  if (name === "kinex_motion_validate") {
    const validation = validateDocument(spec);
    const payload = { ok: validation.ok === true, errors: validation.errors };
    return toolResult(JSON.stringify(payload), payload.ok !== true);
  }
  if (name === "kinex_motion_compile") {
    const compiled = compileSpec(spec);
    if (compiled.ok) return toolResult(compiled.html, false);
    return toolResult(JSON.stringify({ ok: false, errors: compiled.errors }), true);
  }
  const exported = exportMotion(spec, { format: args.format });
  if (exported?.ok === true) return toolResult(exported.output, false);
  return toolResult(JSON.stringify({ ok: false, errors: exported?.errors ?? [] }), true);
}

function processMessage(message) {
  if (!isPlainObject(message)) {
    return errorResponse(null, -32600, "Invalid Request");
  }
  const hasId = Object.prototype.hasOwnProperty.call(message, "id");
  const idValid = !hasId || isValidId(message.id);
  const requestId = hasId && idValid ? message.id : null;
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string" || message.method.length === 0 || !idValid) {
    return errorResponse(requestId, -32600, "Invalid Request");
  }
  if (!hasId) {
    // Notification (including notifications/initialized): never respond.
    return null;
  }
  const params = isPlainObject(message.params) ? message.params : {};
  switch (message.method) {
    case "initialize":
      return successResponse(message.id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "kinex-motion", version: "0.1.6" },
      });
    case "ping":
      return successResponse(message.id, {});
    case "tools/list":
      return successResponse(message.id, { tools: TOOLS });
    case "tools/call": {
      const name = params.name;
      if (name !== "kinex_motion_validate" && name !== "kinex_motion_compile" && name !== "kinex_motion_export") {
        return errorResponse(message.id, -32602, `Unknown tool: ${typeof name === "string" ? name : String(name)}`);
      }
      const args = isPlainObject(params.arguments) ? params.arguments : {};
      return successResponse(message.id, runTool(name, args));
    }
    default:
      return errorResponse(message.id, -32601, `Method not found: ${message.method}`);
  }
}

/**
 * Create a pure JSON-RPC 2.0 handler for the three motion tools.
 * @returns {{handle: (message: unknown) => object | null}}
 */
export function createMcpHandler() {
  return {
    handle(message) {
      try {
        return processMessage(message);
      } catch (error) {
        return errorResponse(null, -32603, `Internal error: ${error?.message ?? String(error)}`);
      }
    },
  };
}

/* ---------------------------- stdio server ----------------------------- */

/**
 * Serve newline-delimited JSON or Content-Length framed JSON-RPC over stdio.
 * Resolves when input ends.
 * @param {{input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream, error?: NodeJS.WritableStream}} [options]
 */
export async function runMcpServer(options = {}) {
  const { input = process.stdin, output = process.stdout, error = process.stderr } = options ?? {};
  const handler = createMcpHandler();
  let buffer = Buffer.alloc(0);
  let discard = 0;

  const log = (message) => {
    try {
      error.write(`kinex-motion mcp: ${message}\n`);
    } catch {
      /* stderr unavailable; ignore */
    }
  };

  const writeResponse = (response, framed) => {
    if (response === null || response === undefined) return;
    const body = Buffer.from(JSON.stringify(response), "utf8");
    if (framed) {
      output.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8"), body]));
    } else {
      output.write(Buffer.concat([body, Buffer.from("\n", "utf8")]));
    }
  };

  const handlePayload = (text, framed) => {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      writeResponse(errorResponse(null, -32700, "Parse error"), framed);
      return;
    }
    writeResponse(handler.handle(message), framed);
  };

  const drain = () => {
    for (;;) {
      if (discard > 0) {
        if (buffer.length === 0) return;
        const take = Math.min(discard, buffer.length);
        buffer = buffer.subarray(take);
        discard -= take;
        continue;
      }

      let start = 0;
      while (start < buffer.length) {
        const byte = buffer[start];
        if (byte === 0x0a || byte === 0x0d || byte === 0x20 || byte === 0x09) start += 1;
        else break;
      }
      if (start > 0) buffer = buffer.subarray(start);
      if (buffer.length === 0) return;

      const prefix = buffer.subarray(0, Math.min(buffer.length, 32)).toString("latin1");
      if (/^Content-Length:/i.test(prefix)) {
        const crlf = buffer.indexOf("\r\n\r\n");
        const lf = buffer.indexOf("\n\n");
        let headerEnd = -1;
        let sepLength = 0;
        if (crlf !== -1 && (lf === -1 || crlf <= lf)) {
          headerEnd = crlf;
          sepLength = 4;
        } else if (lf !== -1) {
          headerEnd = lf;
          sepLength = 2;
        }
        if (headerEnd === -1) {
          if (buffer.length > 8192) {
            log("frame header too large; dropping buffer");
            buffer = Buffer.alloc(0);
          }
          return;
        }
        const header = buffer.subarray(0, headerEnd).toString("utf8");
        const match = /Content-Length\s*:\s*(\d+)/i.exec(header);
        if (!match) {
          log("malformed frame header; skipping");
          buffer = buffer.subarray(headerEnd + sepLength);
          continue;
        }
        const length = Number(match[1]);
        const bodyStart = headerEnd + sepLength;
        if (length > MAX_FRAME_BYTES) {
          log(`frame of ${length} bytes exceeds ${MAX_FRAME_BYTES} byte limit; skipping`);
          buffer = buffer.subarray(bodyStart);
          discard = length;
          continue;
        }
        if (buffer.length < bodyStart + length) return;
        const bodyBuffer = buffer.subarray(bodyStart, bodyStart + length);
        buffer = buffer.subarray(bodyStart + length);
        handlePayload(bodyBuffer.toString("utf8"), true);
        continue;
      }

      const newline = buffer.indexOf(0x0a);
      if (newline === -1) {
        if (buffer.length > MAX_FRAME_BYTES) {
          log(`newline-delimited message exceeds ${MAX_FRAME_BYTES} byte limit; dropping`);
          buffer = Buffer.alloc(0);
        }
        return;
      }
      const line = buffer.subarray(0, newline).toString("utf8").replace(/\r$/, "");
      buffer = buffer.subarray(newline + 1);
      if (line.trim().length === 0) continue;
      handlePayload(line, false);
    }
  };

  try {
    for await (const chunk of input) {
      const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
      buffer = buffer.length === 0 ? data : Buffer.concat([buffer, data]);
      drain();
    }
  } catch (caught) {
    log(`input error: ${caught?.message ?? String(caught)}`);
  }

  if (discard === 0) {
    const rest = buffer.toString("utf8").trim();
    if (rest.length > 0 && (rest.startsWith("{") || rest.startsWith("["))) {
      handlePayload(rest, false);
    }
  }
}
