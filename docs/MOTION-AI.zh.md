# Kinex 动效 AI 接口

状态：`schemaVersion: 1` **已实现**。本文指导如何让 AI 或 Agent 产出**经过校验、可解释**的 Kinex 动效文档。规范模型、校验规则与导出契约见 [`MOTION-LAYER.md`](MOTION-LAYER.md)；本文件覆盖构建在其之上的 AI 面向部分。

AI 接口不依赖模型 SDK，也不访问网络。它是一组任何宿主都能接入自身模型的工件：

| 部件 | 位置 | 用法 |
| --- | --- | --- |
| JSON Schema | `CLI/motion/ai/schema/motion-spec.schema.json` | 结构化输出/工具参数 Schema；`kinex-motion schema` 打印 |
| 系统提示词 | `CLI/motion/ai/prompts.js`（`SYSTEM_PROMPT`） | system/developer 指令；`kinex-motion prompt` 打印 |
| 提示词构造器 | `CLI/motion/ai/prompts.js`（`buildUserPrompt`、`buildRepairPrompt`、`TOOL_DESCRIPTION`） | 构造生成请求与校验反馈修复请求 |
| 黄金夹具 | 由 `CLI/motion/ai/adapter.js` 的 `evaluateFixtures` 读取 | 16 个用例的回归语料（8 有效、8 无效） |
| 评测器 | `CLI/motion/ai/adapter.js` 的 `evaluateFixtures(dir)` | `kinex-motion eval [dir]` 或直接导入函数 |
| MCP 服务 | `CLI/motion/ai/adapter.js` 的 `createMcpHandler()`、`runMcpServer()` | `kinex-motion mcp` 走 stdio |

## 1. Schema

Schema 采用 JSON Schema draft 2020-12，并在一处刻意比核心模型更严格：**每幅图必须有 `caption`**。核心模型仍接受无说明的图表以兼容旧 HTML 导入；AI Schema 不接受，确保生成出来的图表总会陈述自己的解释性论断。

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://kinex.dev/schemas/motion-spec-1.0.0.json",
  "type": "object",
  "additionalProperties": false,
  "required": ["title", "figures"]
}
```

结构沿用 `MOTION-LAYER.md` §2：

- 根：可选 `schemaVersion: 1`、`title`（1–160）、可选 `description`（1–600）、`figures`（1–12）
- 每幅图：`primitive`（`cause` | `flow` | `aggregate`）、可选 `id`、`nodes`（2–12）、必需 `caption`（1–500）、可选 `duration`（100–10000 毫秒）
- 节点：`id`、`title`（1–120）、可选 `note`（1–240）
- `cause`：`from`、`to`
- `flow`：`from`、`to`、可选 `via`（1–8）
- `aggregate`：`inputs`（2–8）、`target`
- 所有对象均闭合（`additionalProperties: false`）

**Schema 校验与语义校验缺一不可。** Schema 只检查 JSON 形状与逐字段边界；文档级规则由 `CLI/motion/core/model.js` 负责，以稳定错误码与 JSON Pointer 路径报告：

- 全文档图表与节点 id 唯一（`E_DUPLICATE_ID`）
- 每个引用都指向同一图表内的节点（`E_DANGLING_REF`）
- 每个节点至少被引用一次（`E_UNUSED_NODE`）
- `from`/`to` 不同（`E_SELF_REF`）；`via` 与汇聚输入角色合法（`E_VIA_INVALID`、`E_AGGREGATE_ARITY`、`E_DUPLICATE_REF`）
- id 模式、时长范围、文本边界与未知字段

只有两层都通过才接受文档。`CLI/motion/ai/schema-check.js` 中的本地 Schema 检查器零依赖，只支持本 Schema 用到的子集（本地 `$ref`、`type`、`const`、`enum`、`pattern`、min/max length、min/max、min/max items、`items`、`required`、`properties`、`additionalProperties: false`、`oneOf`、`allOf`、`anyOf`），不是通用 JSON Schema 实现。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. 提示词

`SYSTEM_PROMPT` 要求只输出一个 JSON 对象，不带散文、Markdown 或代码围栏；将输出限制在三种原语；要求每幅图都写论断式说明；修复时只改报告的路径。`TOOL_DESCRIPTION` 是把校验器/编译器暴露为模型工具时的简短描述。

```js
import {
  SYSTEM_PROMPT,
  buildUserPrompt,
  buildRepairPrompt,
} from "./CLI/motion/ai/prompts.js";

const messages = [
  { role: "system", content: SYSTEM_PROMPT },
  { role: "user", content: buildUserPrompt("Explain why checkout p99 tripled.") },
];

// 模型返回文本后：
const repair = buildRepairPrompt(modelText, validation.errors);
```

`buildUserPrompt(explanation)` 接受字符串或任意可 JSON 序列化值，返回用户消息文本，以 "Return only the JSON document" 结尾。`buildRepairPrompt(previousJson, errors)` 嵌入上一次 JSON 与 `path [CODE]: message` 项目列表，要求输出完整修正对象。两个构造器都不调用模型、不读网络，对怪异输入也不抛错。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. 黄金夹具与评测

每个夹具是一个信封：

```json
{
  "name": "invalid-dangling-ref",
  "valid": false,
  "expectedError": "E_DANGLING_REF",
  "note": "Why this case exists.",
  "spec": { "...": "the motion document" }
}
```

- `valid: true` 用例必须通过语义校验、通过 JSON Schema 检查、编译为规范 HTML，并导出 `html`、`svg`、`embed`。
- `valid: false` 用例必须被至少一层拒绝。出现 `expectedError`（核心错误码）或 `expectedSchemaError: true`（仅 Schema 失败）时会核对。
- 文件按文件名字典序评测。不可读、非法 JSON 或非对象夹具会成为 `E_BAD_FIXTURE` 失败用例，而不抛异常。

`evaluateFixtures(dir)` 返回：

```json
{
  "ok": true,
  "total": 16,
  "passed": 16,
  "failed": 0,
  "cases": [
    {
      "file": "valid-flow-cached-read.json",
      "name": "valid-flow-cached-read",
      "valid": true,
      "passed": true,
      "semanticOk": true,
      "schemaOk": true,
      "errors": [],
      "schemaErrors": [],
      "compileOk": true,
      "exports": { "html": true, "svg": true, "embed": true },
      "sizes": { "html": 41000, "svg": 5200, "embed": 40800 }
    }
  ]
}
```

命令行用法：

```sh
kinex-motion eval                       # 默认夹具目录
kinex-motion eval path/to/fixtures      # 任意信封目录
```

退出码 `0` 表示 `ok: true`；`1` 表示至少一个用例失败或目录/Schema 无法读取。`--help` 打印用法。

当前语料（16 个文件）覆盖三种有效原语、可选字段、多图文档、时长上下界与仅 Schema 失败用例，以及单输入汇聚、悬空引用、重复节点 id、时长越界、缺说明、未知字段、自引用、未使用节点等无效用例。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. MCP 服务

`kinex-motion mcp` 把校验器、编译器与导出器以 **JSON-RPC 2.0** MCP 服务形式通过 stdio 提供。输入同时支持换行分隔 JSON 与 `Content-Length` 分帧 JSON；响应沿用请求的成帧方式。通知（无 `id` 的消息）永不回复。日志只写 stderr，stdout 专用于协议输出。

启动 stdio 服务的 MCP 宿主配置：

```json
{
  "mcpServers": {
    "kinex-motion": {
      "command": "node",
      "args": ["/path/to/Kinex/bin/kinex-motion.js", "mcp"]
    }
  }
}
```

全局/本地安装后同样可写 `kinex-motion mcp`。

### 协议面

- `initialize` → `protocolVersion: "2024-11-05"`、`capabilities: { tools: {} }`、`serverInfo: { name: "kinex-motion", version: "<包版本>" }`（适配器随发布版本更新）
- `ping` → `{}`
- `tools/list` → 下述三个工具
- `tools/call` → `{ content: [{ type: "text", text }], isError }`
- 未知方法 → JSON-RPC `-32601`；未知工具 → `-32602`；非法请求 → `-32600`；畸形 JSON → `-32700`；内部失败 → `-32603`

### 工具

| 工具 | 参数 | 成功结果 | 失败结果 |
| --- | --- | --- | --- |
| `kinex_motion_validate` | `{ spec }` | JSON 文本 `{ ok: true, errors: [] }`，`isError: false` | JSON 文本 `{ ok: false, errors: [...] }`，`isError: true` |
| `kinex_motion_compile` | `{ spec }` | 规范 `data-kx` HTML 片段，`isError: false` | JSON 文本 `{ ok: false, errors: [...] }`，`isError: true` |
| `kinex_motion_export` | `{ spec, format: "html" \| "svg" \| "embed" }` | 导出产物，`isError: false` | JSON 文本 `{ ok: false, errors: [...] }`，`isError: true` |

所有工具的 `spec` 参数均采用上述动效文档 Schema。语义校验失败是 `isError: true` 的普通工具结果，不是 JSON-RPC 错误。stdio 读取器限制单帧 4 MiB；超大帧记到 stderr 并跳过，防止宿主无界增长内存。

### 编程式处理器

```js
import { createMcpHandler } from "./CLI/motion/ai/adapter.js";

const handler = createMcpHandler();
const response = handler.handle({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: {
    name: "kinex_motion_export",
    arguments: { spec: motionDoc, format: "svg" },
  },
});
```

`createMcpHandler()` 纯同步，不写 stdio。`runMcpServer({ input, output, error })` 为其包装 stdio 传输。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. 生成 → 校验 → 修复 → 导出

M1 的故事是一条闭环，而不是单次提示词：

1. 向模型发送 `SYSTEM_PROMPT` 加 `buildUserPrompt(request)`。
2. 把回复解析为 JSON，调用 `validateDocument`（或 validate 工具）。
3. 出错时把 `buildRepairPrompt(modelText, errors)` 发回模型。修复须针对报告的路径并重新输出完整对象。
4. 再次校验；通过后编译为规范 HTML，并导出 HTML、SVG 与 embed。

完整示例见 `CLI/motion` 与相关演示产物：包含解释请求、含 `E_DURATION_RANGE` 与 `E_DANGLING_REF` 的模型输出、修复后的文档及 `html`/`svg`/`embed.html` 三种导出。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. 保证与边界

- **离线且确定**：Schema、提示词、夹具、评测器与 MCP 服务只用 Node 内置模块与既有依赖。产物内嵌运行时与样式表，不增加外部字体、脚本或网络请求。
- **设计上严格**：拒绝未知字段；所有文本按纯文本处理并在输出时转义；除 JSON Schema 外还强制执行文档级 id 与引用完整性。
- **仅静态产物**：HTML、无 JS 动效 SVG、可嵌入 HTML 片段。无视频/MP4 输出，无任意关键帧/缓动，`schemaVersion: 1` 无自定义原语。
- **版本化**：新增原语或变更契约需要新的 `schemaVersion`；Schema 与核心校验器拒绝未知字段而非猜测。Schema 的任何改动必须同步到 `MOTION-LAYER.md`、夹具与测试。
- **不调用模型**：Kinex 不调用 LLM、不保存密钥、不管理会话。生成由宿主模型负责；Kinex 只做校验、借助宿主提供的提示词构造完成修复引导、编译与导出。
