import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateDocument } from "../src/motion/core/model.js";
import { exportMotion } from "../src/motion/export/index.js";
import { compile } from "../src/motion/index.js";
import { validateAgainstSchema } from "../src/motion/ai/schema-check.js";
import {
  SYSTEM_PROMPT,
  TOOL_DESCRIPTION,
  buildUserPrompt,
  buildRepairPrompt,
} from "../src/motion/ai/prompts.js";
import { createMcpHandler, evaluateFixtures } from "../src/motion/ai/adapter.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = path.join(ROOT, "tests", "fixtures", "motion-ai");
const SCHEMA_PATH = path.join(ROOT, "src", "motion", "ai", "schema", "motion-spec.schema.json");
const SCHEMA = JSON.parse(fs.readFileSync(SCHEMA_PATH, "utf8"));

function readFixture(file) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, file), "utf8"));
}

function collectSchemaProblems(node, at = "#", problems = []) {
  if (!node || typeof node !== "object") return problems;
  if (node.properties && node.additionalProperties !== false) problems.push(at);
  for (const [key, value] of Object.entries(node)) {
    collectSchemaProblems(value, `${at}/${key}`, problems);
  }
  return problems;
}

/* ------------------------------- schema -------------------------------- */

test("schema: draft 2020-12, strict objects, local refs, required captions", () => {
  assert.equal(SCHEMA.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(SCHEMA.$id, "https://kinex.dev/schemas/motion-spec-1.0.0.json");
  const raw = fs.readFileSync(SCHEMA_PATH, "utf8");
  const refs = [...raw.matchAll(/"\$ref"\s*:\s*"([^"]+)"/g)].map((match) => match[1]);
  assert.ok(refs.length > 0);
  for (const ref of refs) {
    assert.ok(ref === "#" || ref.startsWith("#/$defs/"), `unexpected ref: ${ref}`);
  }
  assert.deepEqual(collectSchemaProblems(SCHEMA), []);
  assert.deepEqual(
    SCHEMA.$defs.figure.oneOf.map((entry) => entry.$ref),
    ["#/$defs/cause", "#/$defs/flow", "#/$defs/aggregate"],
  );
  assert.equal(SCHEMA.properties.title.maxLength, 160);
  assert.equal(SCHEMA.properties.description.maxLength, 600);
  assert.equal(SCHEMA.properties.schemaVersion.const, 1);
  assert.equal(SCHEMA.properties.figures.minItems, 1);
  assert.equal(SCHEMA.properties.figures.maxItems, 12);
  for (const primitive of ["cause", "flow", "aggregate"]) {
    assert.ok(SCHEMA.$defs[primitive].required.includes("caption"), primitive);
    assert.equal(SCHEMA.$defs[primitive].additionalProperties, false, primitive);
  }
  assert.equal(SCHEMA.$defs.caption.maxLength, 500);
  assert.equal(SCHEMA.$defs.duration.minimum, 100);
  assert.equal(SCHEMA.$defs.duration.maximum, 10000);
  assert.equal(SCHEMA.$defs.id.pattern, "^[A-Za-z][A-Za-z0-9_-]{0,63}$");
  assert.equal(SCHEMA.$defs.node.properties.title.maxLength, 120);
  assert.equal(SCHEMA.$defs.node.properties.note.maxLength, 240);
  assert.equal(SCHEMA.$defs.flow.properties.via.maxItems, 8);
  assert.equal(SCHEMA.$defs.aggregate.properties.inputs.minItems, 2);
  assert.equal(SCHEMA.$defs.aggregate.properties.inputs.maxItems, 8);
});

test("schema-check: valid spec passes; schema-level violations fail", () => {
  const valid = readFixture("valid-cause-retry-storm.json").spec;
  assert.deepEqual(validateAgainstSchema(SCHEMA, valid), { ok: true, errors: [] });

  const badDuration = readFixture("invalid-duration-range.json").spec;
  const durationResult = validateAgainstSchema(SCHEMA, badDuration);
  assert.equal(durationResult.ok, false);
  assert.ok(durationResult.errors.some((error) => error.path === "/figures/0/duration"));

  const missingCaption = readFixture("invalid-missing-caption.json").spec;
  const captionResult = validateAgainstSchema(SCHEMA, missingCaption);
  assert.equal(captionResult.ok, false);
  assert.ok(captionResult.errors.some((error) => error.path === "/figures/0/caption"));

  // Document-wide uniqueness and dangling refs are semantic rules, not schema rules.
  assert.equal(validateAgainstSchema(SCHEMA, readFixture("invalid-duplicate-node-id.json").spec).ok, true);
  assert.equal(validateAgainstSchema(SCHEMA, readFixture("invalid-dangling-ref.json").spec).ok, true);

  // The checker never throws on malformed values.
  for (const value of [undefined, null, 0, "text", [], NaN, Infinity]) {
    const result = validateAgainstSchema(SCHEMA, value);
    assert.equal(result.ok, false);
    assert.ok(Array.isArray(result.errors));
  }
});

/* ------------------------------- prompts ------------------------------- */

test("prompts: exports, size, and content", () => {
  assert.equal(typeof SYSTEM_PROMPT, "string");
  assert.equal(typeof TOOL_DESCRIPTION, "string");
  assert.ok(Buffer.byteLength(SYSTEM_PROMPT, "utf8") < 3 * 1024);
  assert.ok(Buffer.byteLength(SYSTEM_PROMPT, "utf8") > 200);
  assert.ok(TOOL_DESCRIPTION.length > 40);
  for (const word of ["caption", "cause", "flow", "aggregate", "JSON", "HTML", "id"]) {
    assert.ok(SYSTEM_PROMPT.includes(word), `SYSTEM_PROMPT should mention ${word}`);
  }

  const user = buildUserPrompt("Why did checkout p99 triple on Tuesday?");
  assert.equal(typeof user, "string");
  assert.ok(user.includes("Why did checkout p99 triple on Tuesday?"));

  const repair = buildRepairPrompt(
    { title: "Broken document" },
    [{ code: "E_DURATION_RANGE", path: "/figures/0/duration", message: "too slow" }],
  );
  assert.equal(typeof repair, "string");
  assert.ok(repair.includes("/figures/0/duration"));
  assert.ok(repair.includes("E_DURATION_RANGE"));
  assert.ok(repair.includes("too slow"));
  assert.ok(repair.includes("Broken document"));
  assert.ok(repair.includes("complete corrected object"));
});

/* ------------------------------ fixtures ------------------------------- */

test("evaluateFixtures: all 16 goldens pass (8 valid, 8 invalid)", async () => {
  const summary = await evaluateFixtures(FIXTURES);
  assert.equal(summary.ok, true);
  assert.equal(summary.total, 16);
  assert.equal(summary.passed, 16);
  assert.equal(summary.failed, 0);
  assert.equal(summary.cases.length, 16);
  assert.deepEqual(
    summary.cases.map((entry) => entry.file),
    [...summary.cases.map((entry) => entry.file)].sort(),
  );

  const validCases = summary.cases.filter((entry) => entry.valid);
  const invalidCases = summary.cases.filter((entry) => !entry.valid);
  assert.equal(validCases.length, 8);
  assert.equal(invalidCases.length, 8);

  for (const entry of validCases) {
    assert.equal(entry.passed, true, entry.file);
    assert.equal(entry.semanticOk, true, entry.file);
    assert.equal(entry.schemaOk, true, entry.file);
    assert.equal(entry.compileOk, true, entry.file);
    assert.deepEqual(entry.exports, { html: true, svg: true, embed: true }, entry.file);
    assert.ok(entry.sizes, entry.file);
    for (const format of ["html", "svg", "embed"]) {
      assert.ok(entry.sizes[format] > 0, `${entry.file} ${format} size`);
    }
    assert.deepEqual(entry.errors, []);
    assert.deepEqual(entry.schemaErrors, []);
  }

  for (const entry of invalidCases) {
    assert.equal(entry.passed, true, entry.file);
    if (entry.expectedError) {
      const codes = entry.errors.map((error) => error.code);
      assert.ok(codes.includes(entry.expectedError), `${entry.file} should report ${entry.expectedError}`);
    }
    if (entry.expectedSchemaError) {
      assert.equal(entry.schemaOk, false, entry.file);
    }
  }

  const missingCaption = summary.cases.find((entry) => entry.file === "invalid-missing-caption.json");
  assert.ok(missingCaption);
  assert.equal(missingCaption.semanticOk, true);
  assert.equal(missingCaption.schemaOk, false);
  assert.equal(missingCaption.expectedSchemaError, true);

  const multiSpec = readFixture("valid-multi-figure.json").spec;
  assert.ok(multiSpec.figures.length > 1);
  const multiCase = summary.cases.find((entry) => entry.file === "valid-multi-figure.json");
  assert.equal(multiCase.valid, true);
  assert.equal(multiCase.passed, true);
});

test("evaluateFixtures: malformed fixtures and missing directories never throw", async () => {
  const missingDir = path.join(os.tmpdir(), `kinex-motion-ai-missing-${process.pid}`);
  const missing = await evaluateFixtures(missingDir);
  assert.equal(missing.ok, false);
  assert.equal(missing.total, 0);
  assert.equal(missing.passed, 0);
  assert.equal(missing.failed, 0);
  assert.deepEqual(missing.cases, []);
  assert.equal(typeof missing.error, "string");

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kinex-motion-ai-"));
  try {
    fs.writeFileSync(path.join(temp, "a-bad.json"), "{ not json", "utf8");
    fs.writeFileSync(path.join(temp, "b-good.json"), JSON.stringify(readFixture("valid-cause-retry-storm.json")), "utf8");
    const result = await evaluateFixtures(temp);
    assert.equal(result.ok, false);
    assert.equal(result.total, 2);
    assert.equal(result.passed, 1);
    assert.equal(result.failed, 1);
    assert.deepEqual(result.cases.map((entry) => entry.file), ["a-bad.json", "b-good.json"]);
    assert.equal(result.cases[0].passed, false);
    assert.equal(result.cases[0].errors[0].code, "E_BAD_FIXTURE");
    assert.equal(result.cases[1].passed, true);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

/* ---------------------------- MCP handler ------------------------------ */

test("createMcpHandler: protocol methods, tools, and errors", () => {
  const handler = createMcpHandler();
  const validSpec = readFixture("valid-cause-retry-storm.json").spec;
  const invalidSpec = readFixture("invalid-dangling-ref.json").spec;
  const call = (id, name, args) =>
    handler.handle({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    });

  const init = handler.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } },
  });
  assert.equal(init.jsonrpc, "2.0");
  assert.equal(init.id, 1);
  assert.equal(init.result.protocolVersion, "2024-11-05");
  assert.deepEqual(init.result.capabilities, { tools: {} });
  assert.deepEqual(init.result.serverInfo, { name: "kinex-motion", version: "0.1.6" });

  assert.deepEqual(handler.handle({ jsonrpc: "2.0", id: 2, method: "ping" }), {
    jsonrpc: "2.0",
    id: 2,
    result: {},
  });

  const listed = handler.handle({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  assert.equal(listed.id, 3);
  assert.deepEqual(
    listed.result.tools.map((tool) => tool.name).sort(),
    ["kinex_motion_compile", "kinex_motion_export", "kinex_motion_validate"],
  );
  for (const tool of listed.result.tools) {
    assert.equal(tool.inputSchema.type, "object");
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(Array.isArray(tool.inputSchema.required));
    assert.ok(tool.description.length > 20);
  }
  const exportTool = listed.result.tools.find((tool) => tool.name === "kinex_motion_export");
  assert.deepEqual(exportTool.inputSchema.properties.format.enum, ["html", "svg", "embed"]);
  assert.deepEqual(exportTool.inputSchema.required, ["spec", "format"]);

  // validate: valid and semantic-invalid are normal results.
  const validResult = call(4, "kinex_motion_validate", { spec: validSpec });
  assert.equal(validResult.id, 4);
  assert.equal(validResult.result.isError, false);
  assert.equal(validResult.result.content[0].type, "text");
  assert.deepEqual(JSON.parse(validResult.result.content[0].text), { ok: true, errors: [] });

  const invalidResult = call(5, "kinex_motion_validate", { spec: invalidSpec });
  assert.equal(invalidResult.result.isError, true);
  const invalidPayload = JSON.parse(invalidResult.result.content[0].text);
  assert.equal(invalidPayload.ok, false);
  assert.ok(invalidPayload.errors.some((error) => error.code === "E_DANGLING_REF"));

  // Missing spec is a normal validation failure, not a protocol error.
  const missingSpec = call(6, "kinex_motion_validate", {});
  assert.equal(missingSpec.result.isError, true);
  assert.equal(JSON.parse(missingSpec.result.content[0].text).ok, false);

  // compile: HTML on success, JSON errors on failure.
  const compiled = call(7, "kinex_motion_compile", { spec: validSpec });
  assert.equal(compiled.result.isError, false);
  assert.ok(compiled.result.content[0].text.includes("<figure"));
  assert.ok(compiled.result.content[0].text.includes("data-kx"));
  const compileFailed = call(8, "kinex_motion_compile", { spec: invalidSpec });
  assert.equal(compileFailed.result.isError, true);
  assert.ok(JSON.parse(compileFailed.result.content[0].text).errors.length > 0);

  // export: all three formats plus unsupported format.
  for (const format of ["html", "svg", "embed"]) {
    const exported = call(9, "kinex_motion_export", { spec: validSpec, format });
    assert.equal(exported.result.isError, false, format);
    assert.ok(exported.result.content[0].text.length > 0, format);
  }
  const badFormat = call(10, "kinex_motion_export", { spec: validSpec, format: "pdf" });
  assert.equal(badFormat.result.isError, true);
  const badFormatPayload = JSON.parse(badFormat.result.content[0].text);
  assert.ok(badFormatPayload.errors.some((error) => error.code === "E_UNSUPPORTED_FORMAT"));
  const exportFailed = call(11, "kinex_motion_export", { spec: invalidSpec, format: "svg" });
  assert.equal(exportFailed.result.isError, true);

  // Protocol errors.
  const unknownTool = call(12, "kinex_motion_nope", {});
  assert.equal(unknownTool.error.code, -32602);
  assert.equal(unknownTool.result, undefined);
  const unknownMethod = handler.handle({ jsonrpc: "2.0", id: 13, method: "resources/list" });
  assert.equal(unknownMethod.error.code, -32601);
  const invalidShape = handler.handle({ jsonrpc: "2.0", id: 14 });
  assert.equal(invalidShape.error.code, -32600);
  const notObject = handler.handle("not an object");
  assert.equal(notObject.error.code, -32600);
  assert.equal(notObject.id, null);

  // Notifications never produce a response.
  assert.equal(handler.handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal(handler.handle({ jsonrpc: "2.0", method: "notifications/unknown" }), null);
  assert.equal(handler.handle({ jsonrpc: "2.0", method: "ping" }), null);
});

/* ----------------------------- MCP stdio ------------------------------- */

function spawnServer() {
  const child = spawn(process.execPath, ["bin/kinex-motion.js", "mcp"], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = Buffer.alloc(0);
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout = Buffer.concat([stdout, chunk]);
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const exited = new Promise((resolve) => {
    child.on("close", (code, signal) => resolve({ code, signal }));
  });
  return {
    child,
    stdout: () => stdout,
    stderr: () => stderr,
    exited,
  };
}

async function waitFor(predicate, label, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (predicate()) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

function withTimeout(promise, timeoutMs, label, onTimeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try {
        onTimeout?.();
      } catch {
        /* ignore */
      }
      reject(new Error(`Timed out waiting for ${label}`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function parseFramed(buffer) {
  const frames = [];
  let offset = 0;
  for (;;) {
    const headerEnd = buffer.indexOf("\r\n\r\n", offset);
    if (headerEnd === -1) break;
    const header = buffer.subarray(offset, headerEnd).toString("utf8");
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) break;
    const length = Number(match[1]);
    const bodyStart = headerEnd + 4;
    if (buffer.length < bodyStart + length) break;
    frames.push(JSON.parse(buffer.subarray(bodyStart, bodyStart + length).toString("utf8")));
    offset = bodyStart + length;
  }
  return frames;
}

test("MCP stdio: newline-delimited session", { timeout: 15000 }, async () => {
  const server = spawnServer();
  const validSpec = readFixture("valid-cause-retry-storm.json").spec;
  const invalidSpec = readFixture("invalid-dangling-ref.json").spec;
  try {
    const messages = [
      "{ not valid json",
      "",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } },
      }),
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "kinex_motion_validate", arguments: { spec: validSpec } },
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "kinex_motion_validate", arguments: { spec: invalidSpec } },
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "kinex_motion_compile", arguments: { spec: validSpec } },
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: { name: "kinex_motion_export", arguments: { spec: validSpec, format: "svg" } },
      }),
      JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ping" }),
    ];
    server.child.stdin.write(`${messages.join("\n")}\n`);
    await waitFor(
      () => (server.stdout().toString("utf8").match(/\n/g) ?? []).length >= 8,
      "8 newline-framed responses",
    );
    server.child.stdin.end();
    const exit = await withTimeout(server.exited, 5000, "server exit", () => server.child.kill());
    assert.equal(exit.code, 0);
    assert.equal(server.stderr(), "");

    const text = server.stdout().toString("utf8");
    assert.ok(!text.includes("kinex-motion mcp:"), "stdout must not contain logs");
    const lines = text.split("\n").filter((line) => line.trim().length > 0);
    assert.equal(lines.length, 8);
    const responses = lines.map((line) => JSON.parse(line));
    assert.deepEqual(responses.map((response) => response.id), [null, 1, 2, 3, 4, 5, 6, 7]);
    for (const response of responses) assert.equal(response.jsonrpc, "2.0");

    assert.equal(responses[0].error.code, -32700);
    assert.equal(responses[1].result.protocolVersion, "2024-11-05");
    assert.equal(responses[2].result.tools.length, 3);
    assert.equal(responses[3].result.isError, false);
    assert.equal(JSON.parse(responses[3].result.content[0].text).ok, true);
    assert.equal(responses[4].result.isError, true);
    assert.ok(
      JSON.parse(responses[4].result.content[0].text).errors.some((error) => error.code === "E_DANGLING_REF"),
    );
    assert.equal(responses[5].result.isError, false);
    assert.ok(responses[5].result.content[0].text.includes("<figure"));
    assert.equal(responses[6].result.isError, false);
    assert.ok(responses[6].result.content[0].text.includes("<svg"));
    assert.deepEqual(responses[7].result, {});
  } finally {
    server.child.kill();
  }
});

test("MCP stdio: Content-Length framed session", { timeout: 15000 }, async () => {
  const server = spawnServer();
  const unicodeSpec = {
    title: "Café queue — why it stalled",
    figures: [
      {
        primitive: "cause",
        from: "a",
        to: "b",
        caption: "Café orders stalled because the retry loop kept the single till busy.",
        nodes: [
          { id: "a", title: "Retry loop" },
          { id: "b", title: "Stalled till" },
        ],
      },
    ],
  };
  const frame = (message) => {
    const body = Buffer.from(JSON.stringify(message), "utf8");
    return Buffer.concat([
      Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8"),
      body,
    ]);
  };
  try {
    server.child.stdin.write(
      frame({
        jsonrpc: "2.0",
        id: 10,
        method: "initialize",
        params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } },
      }),
    );
    server.child.stdin.write(
      frame({
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: { name: "kinex_motion_validate", arguments: { spec: unicodeSpec } },
      }),
    );
    await waitFor(() => parseFramed(server.stdout()).length >= 2, "2 framed responses");
    server.child.stdin.end();
    const exit = await withTimeout(server.exited, 5000, "server exit", () => server.child.kill());
    assert.equal(exit.code, 0);
    assert.equal(server.stderr(), "");

    const raw = server.stdout();
    assert.ok(raw.subarray(0, 15).toString("latin1").startsWith("Content-Length:"));
    const frames = parseFramed(raw);
    assert.equal(frames.length, 2);
    assert.deepEqual(frames.map((response) => response.id), [10, 11]);
    assert.equal(frames[0].result.protocolVersion, "2024-11-05");
    assert.equal(frames[1].result.isError, false);
    assert.equal(JSON.parse(frames[1].result.content[0].text).ok, true);
  } finally {
    server.child.kill();
  }
});

/* --------------------------- repair story ------------------------------ */

test("AI repair story: invalid demo is diagnosed and the repaired demo exports", () => {
  const aiDir = path.join(ROOT, "examples", "explanation-layer", "ai");
  const invalidSpec = JSON.parse(fs.readFileSync(path.join(aiDir, "checkout-p99-invalid.json"), "utf8"));
  const validation = validateDocument(invalidSpec);
  assert.equal(validation.ok, false);
  const codes = validation.errors.map((error) => error.code);
  assert.ok(codes.includes("E_DANGLING_REF"));
  assert.ok(codes.includes("E_DURATION_RANGE"));
  const paths = validation.errors.map((error) => error.path);
  assert.ok(paths.includes("/figures/0/inputs/2"));
  assert.ok(paths.includes("/figures/0/duration"));
  assert.equal(validateAgainstSchema(SCHEMA, invalidSpec).ok, false);

  const repairPrompt = buildRepairPrompt(invalidSpec, validation.errors);
  assert.ok(repairPrompt.includes("/figures/0/inputs/2"));
  assert.ok(repairPrompt.includes("/figures/0/duration"));
  assert.ok(repairPrompt.includes("E_DANGLING_REF"));
  assert.ok(repairPrompt.includes("E_DURATION_RANGE"));
  assert.ok(repairPrompt.includes("Why checkout p99 tripled on Tuesday"));

  const repairedSpec = JSON.parse(fs.readFileSync(path.join(aiDir, "checkout-p99.json"), "utf8"));
  assert.equal(validateDocument(repairedSpec).ok, true);
  assert.equal(validateAgainstSchema(SCHEMA, repairedSpec).ok, true);
  const compiled = compile(repairedSpec);
  assert.equal(compiled.ok, true);
  assert.ok(compiled.html.includes("<figure"));
  for (const format of ["html", "svg", "embed"]) {
    const exported = exportMotion(repairedSpec, { format });
    assert.equal(exported.ok, true, format);
    assert.ok(exported.output.length > 0, format);
  }
});
