/* Kinex explanation motion command line interface. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compile,
  compileMarkdown,
  exportMotion,
  evaluateFixtures,
  importMotionHtml,
  normalizeDocument,
  renderDocumentHtml,
  runMcpServer,
  validateDocument,
} from "./index.js";
import { SYSTEM_PROMPT } from "./ai/prompts.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(HERE, "ai", "schema", "motion-spec.schema.json");
const DEFAULT_FIXTURES = path.join(HERE, "..", "..", "tests", "fixtures", "motion-ai");

const HELP = `kinex-motion — validated explanation motion

Usage: kinex-motion <command> [options]

Commands:
  validate [file|-]                          Validate a JSON motion document
  compile [file|-] [--out path] [--type type] Compile JSON, Markdown or motion HTML
  export [file|-] --format html|svg|embed [--out path]
                                             Export an offline artifact
  eval [fixtures-dir]                        Run the golden fixture evaluation
  schema                                     Print the AI JSON Schema
  prompt                                     Print the system prompt
  mcp                                        Run the MCP stdio server
  --help, --version                          Show help or version

Use "-" or omit the file to read standard input.
`;

class UsageError extends Error {}

function writeJson(stream, value) {
  stream.write(`${JSON.stringify(value, null, 2)}\n`);
}

function writeText(stream, text) {
  stream.write(text.endsWith("\n") ? text : `${text}\n`);
}

function parseCommandArgs(args, valueOptions) {
  const options = {};
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const name = equals === -1 ? arg.slice(2) : arg.slice(2, equals);
      if (!valueOptions.includes(name)) {
        throw new UsageError(`Unknown option "--${name}".`);
      }
      let value;
      if (equals !== -1) {
        value = arg.slice(equals + 1);
      } else {
        index += 1;
        if (index >= args.length) {
          throw new UsageError(`Option "--${name}" requires a value.`);
        }
        value = args[index];
      }
      if (value === "") throw new UsageError(`Option "--${name}" requires a value.`);
      options[name] = value;
      continue;
    }
    if (arg.length > 1 && arg.startsWith("-")) {
      throw new UsageError(`Unknown option "${arg}".`);
    }
    positional.push(arg);
  }
  return { options, positional };
}

function requireFile(positional) {
  if (positional.length > 1) {
    throw new UsageError(`Expected at most one input file, got ${positional.length}.`);
  }
  return positional[0] ?? "-";
}

async function readInput(file, io) {
  if (file === "-") {
    const chunks = [];
    for await (const chunk of io.stdin) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  const target = path.resolve(io.cwd, file);
  return fs.promises.readFile(target, "utf8");
}

async function writeOutput(text, out, io) {
  if (out) {
    const target = path.resolve(io.cwd, out);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, text.endsWith("\n") ? text : `${text}\n`, "utf8");
    return;
  }
  writeText(io.stdout, text);
}

function parseJsonInput(text) {
  try {
    return { ok: true, value: JSON.parse(text), errors: [] };
  } catch (error) {
    return {
      ok: false,
      value: null,
      errors: [
        {
          code: "E_INVALID_JSON",
          path: "",
          message: `Invalid JSON input: ${error.message}`,
        },
      ],
    };
  }
}

function detectType(type, file, content) {
  if (type) {
    if (type === "json" || type === "markdown" || type === "html") return type;
    throw new UsageError('Option "--type" must be one of json, markdown, html.');
  }
  const lower = file === "-" ? "" : file.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (/^```kx\s*$/m.test(content)) return "markdown";
  if (/<[a-z][^>]*\sdata-kx(?=[\s=>/])/i.test(content)) return "html";
  return "json";
}

async function commandValidate(args, io) {
  const { options, positional } = parseCommandArgs(args, []);
  if (options.help) {
    writeText(io.stdout, "Usage: kinex-motion validate [file|-]");
    return 0;
  }
  const file = requireFile(positional);
  const text = await readInput(file, io);
  const parsed = parseJsonInput(text);
  const result = parsed.ok ? validateDocument(parsed.value) : { ok: false, errors: parsed.errors };
  writeJson(io.stdout, result);
  return result.ok ? 0 : 1;
}

async function commandCompile(args, io) {
  const { options, positional } = parseCommandArgs(args, ["out", "type"]);
  if (options.help) {
    writeText(
      io.stdout,
      "Usage: kinex-motion compile [file|-] [--out path] [--type json|markdown|html]",
    );
    return 0;
  }
  const file = requireFile(positional);
  const content = await readInput(file, io);
  const type = detectType(options.type, file, content);
  let html;
  let errors;
  if (type === "markdown") {
    const result = compileMarkdown(content);
    html = result.html;
    errors = result.errors;
  } else if (type === "html") {
    const imported = importMotionHtml(content);
    if (!imported.ok) {
      errors = imported.errors;
    } else {
      const compiled = compile(normalizeDocument(imported.document));
      html = compiled.html;
      errors = compiled.errors;
    }
  } else {
    const parsed = parseJsonInput(content);
    if (!parsed.ok) {
      errors = parsed.errors;
    } else {
      const compiled = compile(parsed.value);
      html = compiled.html;
      errors = compiled.errors;
    }
  }
  if (errors.length > 0) {
    writeJson(io.stderr, { ok: false, errors });
    return 1;
  }
  await writeOutput(html, options.out, io);
  return 0;
}

async function commandExport(args, io) {
  const { options, positional } = parseCommandArgs(args, ["format", "out"]);
  if (options.help) {
    writeText(
      io.stdout,
      "Usage: kinex-motion export [file|-] --format html|svg|embed [--out path]",
    );
    return 0;
  }
  if (!options.format) throw new UsageError('Option "--format" is required.');
  const file = requireFile(positional);
  const content = await readInput(file, io);
  const parsed = parseJsonInput(content);
  if (!parsed.ok) {
    writeJson(io.stderr, { ok: false, errors: parsed.errors });
    return 1;
  }
  const result = exportMotion(parsed.value, { format: options.format });
  if (!result.ok) {
    writeJson(io.stderr, { ok: false, errors: result.errors });
    return 1;
  }
  await writeOutput(result.output, options.out, io);
  return 0;
}

async function commandSchema(args, io) {
  const { options, positional } = parseCommandArgs(args, []);
  if (options.help) {
    writeText(io.stdout, "Usage: kinex-motion schema");
    return 0;
  }
  if (positional.length > 0) throw new UsageError("schema takes no arguments.");
  const schema = JSON.parse(await fs.promises.readFile(SCHEMA_PATH, "utf8"));
  writeJson(io.stdout, schema);
  return 0;
}

async function commandPrompt(args, io) {
  const { options, positional } = parseCommandArgs(args, []);
  if (options.help) {
    writeText(io.stdout, "Usage: kinex-motion prompt");
    return 0;
  }
  if (positional.length > 0) throw new UsageError("prompt takes no arguments.");
  writeText(io.stdout, SYSTEM_PROMPT);
  return 0;
}

async function commandEval(args, io) {
  const { options, positional } = parseCommandArgs(args, []);
  if (options.help) {
    writeText(io.stdout, "Usage: kinex-motion eval [fixtures-dir]");
    return 0;
  }
  const file = requireFile(positional);
  const dir =
    file === "-" || file === undefined
      ? DEFAULT_FIXTURES
      : path.resolve(io.cwd, file);
  const result = await evaluateFixtures(dir);
  writeJson(io.stdout, result);
  return result.ok ? 0 : 1;
}

async function commandMcp(args, io) {
  const { options, positional } = parseCommandArgs(args, []);
  if (options.help) {
    writeText(io.stdout, "Usage: kinex-motion mcp");
    return 0;
  }
  if (positional.length > 0) throw new UsageError("mcp takes no arguments.");
  await runMcpServer({ input: io.stdin, output: io.stdout, error: io.stderr });
  return 0;
}

function readVersion() {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(HERE, "..", "..", "package.json"), "utf8"),
    );
    return pkg.version || "0.1.6";
  } catch {
    return "0.1.6";
  }
}

export async function runCli(argv = process.argv.slice(2), io = {}) {
  const context = {
    stdin: io.stdin ?? process.stdin,
    stdout: io.stdout ?? process.stdout,
    stderr: io.stderr ?? process.stderr,
    cwd: io.cwd ?? process.cwd(),
  };
  const args = Array.isArray(argv) ? argv.slice() : [];
  if (args.length === 0) {
    writeText(context.stdout, HELP);
    return 0;
  }
  if (args[0] === "--help" || args[0] === "-h" || args[0] === "help") {
    writeText(context.stdout, HELP);
    return 0;
  }
  if (args[0] === "--version" || args[0] === "-v" || args[0] === "version") {
    writeText(context.stdout, readVersion());
    return 0;
  }
  const [command, ...rest] = args;
  try {
    switch (command) {
      case "validate":
        return await commandValidate(rest, context);
      case "compile":
        return await commandCompile(rest, context);
      case "export":
        return await commandExport(rest, context);
      case "schema":
        return await commandSchema(rest, context);
      case "prompt":
        return await commandPrompt(rest, context);
      case "eval":
        return await commandEval(rest, context);
      case "mcp":
        return await commandMcp(rest, context);
      default:
        throw new UsageError(`Unknown command "${command}". Run kinex-motion --help.`);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      context.stderr.write(`error: ${error.message}\n`);
      return 2;
    }
    context.stderr.write(`error: ${error?.message ?? String(error)}\n`);
    return 2;
  }
}
