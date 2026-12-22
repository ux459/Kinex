import { Command } from "commander";
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KinexError } from "./errors.js";
import { assertAstroBuilder, buildWebsite, devWebsite, defaultOutDir } from "./astro-builder.js";
import { parseDsl, compileDsl } from "./dsl.js";
import { listSkills, listMcpTools, phpGatewayState } from "./engine.js";
import { createP2pManifest } from "./p2p.js";
import { CONTRACTS, SDK_VERSION, validateManifest } from "./sdk.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

export async function runCli(argv = process.argv) {
  const program = new Command();
  program
    .name("kinex")
    .description("Kinex 0.1.8 · Astro 强制构建器 + 增强滚动叙事 + 自研解释动效/Skill/MCP/DSL/P2P")
    .version(pkg.version, "-V, --version");

  if (argv.length === 2 && (argv[0] === "--version" || argv[1] === "-V")) {
    console.log(pkg.version);
    return;
  }

  program.command("build")
    .description("强制使用 Astro 构建 Theme/Website 并核验 CNAME")
    .option("-o, --out <dir>", "输出目录", defaultOutDir)
    .action(async (opts) => {
      const res = await buildWebsite({ outDir: path.resolve(opts.out) });
      console.log(`Astro 构建完成：${res.outDir} · CNAME ${res.cname}`);
    });

  program.command("dev")
    .description("启动 Astro 本地预览")
    .option("-p, --port <port>", "端口", "4321")
    .action(async (opts) => {
      assertAstroBuilder();
      await devWebsite({ port: Number(opts.port) });
    });

  const dsl = program.command("dsl").description("Kinex 声明式 DSL 校验与编译");
  dsl.command("validate [file]")
    .description("校验 DSL 文件（缺省从 stdin 读取）")
    .action(async (file) => {
      const parsed = parseDsl(await readInput(file));
      console.log(JSON.stringify({ ok: parsed.ok, errors: parsed.errors }, null, 2));
      if (!parsed.ok) process.exitCode = 1;
    });
  dsl.command("compile [file]")
    .description("编译 DSL 为 Astro 数据模块")
    .option("-o, --out <file>", "输出文件，缺省打印到 stdout")
    .action(async (file, opts) => {
      const result = compileDsl(await readInput(file));
      if (!result.ok) {
        console.error(JSON.stringify({ ok: false, errors: result.errors }, null, 2));
        process.exitCode = 1;
        return;
      }
      if (opts.out) await fs.writeFile(opts.out, result.output);
      else console.log(result.output);
    });

  program.command("skill")
    .description("列出 Kinex 引擎内置 Skill")
    .action(() => console.log(JSON.stringify(listSkills(), null, 2)));

  program.command("mcp")
    .description("列出 MCP 工具面（完整 stdio 服务请用 kinex-motion mcp）")
    .action(() => console.log(JSON.stringify(listMcpTools(), null, 2)));

  program.command("engine")
    .description("输出 0.1.8 引擎信息，含可选 PHP 网关状态")
    .action(() => console.log(JSON.stringify({
      version: pkg.version,
      builder: "astro",
      website: "Theme/Website",
      domain: "kinex.cobo.zh.kg",
      php: phpGatewayState(),
      sdkVersion: SDK_VERSION,
      contracts: Object.keys(CONTRACTS),
    }, null, 2)));

  program.command("p2p")
    .description("为构建产物生成内容寻址 P2P 清单")
    .option("-o, --out <dir>", "构建目录", defaultOutDir)
    .action(async (opts) => {
      const manifest = await createP2pManifest(path.resolve(opts.out));
      console.log(`P2P 清单：${manifest.count} 个文件，${manifest.totalBytes} 字节，sha256`);
    });

  program.command("plugin-sdk")
    .description("输出插件 SDK 契约清单，或校验本地插件清单")
    .argument("[manifest]", "plugin.json 路径")
    .action(async (manifestPath) => {
      if (!manifestPath) {
        console.log(JSON.stringify({ version: SDK_VERSION, contracts: CONTRACTS }, null, 2));
        return;
      }
      const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      const errors = validateManifest(manifest);
      console.log(JSON.stringify({ ok: errors.length === 0, errors }, null, 2));
      if (errors.length) process.exitCode = 1;
    });

  // Motion engine commands come from CLI/motion/cli.js (self-handled, no template kernel).
  const { runCli: runMotionCli } = await import("./motion/cli.js");
  const motion = program.command("motion").description("解释动效引擎：校验、编译、导出与评估");
  motion.command("validate [file]").description("校验动效 JSON 文档")
    .action(async (file) => { process.exitCode = await runMotionCli(["validate", ...(file ? [file] : [])]); });
  motion.command("compile [file]").description("编译为规范 data-kx HTML")
    .option("--type <type>", "json|markdown|html")
    .option("-o, --out <file>", "输出文件")
    .action(async (file, opts) => runMotionCli([
      "compile", ...(file ? [file] : []),
      ...(opts.type ? ["--type", opts.type] : []),
      ...(opts.out ? ["--out", opts.out] : []),
    ]));
  motion.command("eval [dir]").description("评测黄金夹具")
    .action(async (dir) => { process.exitCode = await runMotionCli(["eval", ...(dir ? [dir] : [])]); });
  motion.command("mcp").description("启动 MCP stdio 服务")
    .action(async () => { process.exitCode = await runMotionCli(["mcp"]); });

  if (argv.length <= 2) {
    program.outputHelp();
    return;
  }
  await program.parseAsync(argv);
}

async function readInput(file) {
  if (file && file !== "-") return fs.readFile(file, "utf8");
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}
