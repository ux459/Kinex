# Kinex 解释动效层（M1 规范与架构）

状态：**M1 契约** · `schemaVersion: 1` · 独立运行（不依赖 `site.json`、不依赖插件内核）

本文是 M1 解释层的唯一实现契约。它建立在 Kinex 既有 `data-kx` 原语（`cause`、`flow`、`aggregate`）与 `docs/research/explanation-layer.md` 研究备忘录之上。目标是**经过验证的解释性动效**，而不是通用动画工具箱：AI 或人写下一小段 JSON 论断，无需浏览器的校验器以稳定错误码接受或拒绝，确定性导出器产出可读的离线产物。

## 1. 范围与定位

- **范围内**：三原语文档模型；严格语义校验；围栏 ```kx Markdown 块；规范 `data-kx` HTML；独立 HTML、无 JavaScript 动效 SVG、可嵌入 HTML 片段导出；AI JSON Schema、提示词、黄金夹具、脚本化评测、CLI 与 MCP stdio 适配器；一个杀手级演示。
- **范围外**：npm 发布、视频/MP4、任意关键帧/缓动、自定义原语、基于浏览器的布局或截图、新增运行时依赖、改动既有 Kinex 构建管线或 `explain-motion` 插件行为。
- **兼容性**：规范 HTML 沿用既有标记/运行时契约（`docs/EXPLAIN-MOTION.md`）。既有站点测试与示例站点保持通过。共享文件（`package.json`、README、架构文档）仅由 Lead 修改；`package.json` 只增加 `kinex-motion` bin 入口。
- **宿主边界**：`CLI/motion/**` 不导入 Kinex 内核/站点代码；只有导出器读取既有浏览器运行时/CSS 文件用于内联。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. 文档模型

模型中所有文本都是纯文本。输出时转义，绝不按 HTML 或 Markdown 解释。编译时裁剪文本字段首尾空白，保留内部空白。每一层都拒绝未知属性。

### 2.1 文档

```json
{
  "schemaVersion": 1,
  "title": "The Retry Storm",
  "description": "One slow query became a 30 second outage.",
  "figures": [ { "primitive": "cause", "...": "..." } ]
}
```

| 字段 | 必需 | 规则 |
| --- | --- | --- |
| `schemaVersion` | 否 | 若存在必须为 `1`，否则 `E_UNSUPPORTED_VERSION`。 |
| `title` | 是 | 字符串，裁剪后 1–160 字符（空则 `E_REQUIRED`）。 |
| `description` | 否 | 字符串，裁剪后 1–600 字符。 |
| `figures` | 是 | 1–12 幅图组成的数组（缺失或空为 `E_REQUIRED`，超过 12 为 `E_LIMIT`）。 |

### 2.2 图表与节点

每幅图有 `primitive`、`nodes`、可选 `id`、`caption`、`duration`，以及该原语的引用字段。节点为 `{ "id": "...", "title": "...", "note": "..." }`。

| 字段 | 规则 |
| --- | --- |
| 图表/节点 `id` | 匹配 `^[A-Za-z][A-Za-z0-9_-]{0,63}$`（`E_INVALID_ID`）。全文档所有图表与节点 id 唯一（`E_DUPLICATE_ID`，同时保证 HTML id 合法）。图表 `id` 可选。 |
| `title`（文档/节点） | 必需字符串；节点标题裁剪后 1–120 字符；空为 `E_REQUIRED`。 |
| `note`（节点） | 可选字符串；若存在，裁剪后 1–240 字符。 |
| `caption`（图表） | 核心模型为兼容旧 HTML 导入而可选；推荐填写，**AI JSON Schema 强制要求**。若存在，裁剪后 1–500 字符。 |
| `duration` | 可选有限数，范围 `[100, 10000]` 毫秒；默认 `1100`；越界/非有限为 `E_DURATION_RANGE`。导出总是写出有效时长。 |
| `nodes` | 数组，2–12 个节点（超过 12 为 `E_LIMIT`）。全文档不得有重复节点 id。 |
| `primitive` | `cause`、`flow` 或 `aggregate`；其他为 `E_UNKNOWN_PRIMITIVE`。 |

**原语引用规则**

- `cause`：`from`（id）、`to`（id），二者必须不同（`E_SELF_REF`）。
- `flow`：`from`、`to`（不同，`E_SELF_REF`），可选 `via` 数组，1–8 个唯一 id。`via` 存在时必须非空且不含 `from`/`to`（`E_VIA_INVALID`）；重复条目为 `E_DUPLICATE_REF`；超过 8 条为 `E_LIMIT`。
- `aggregate`：`inputs` 数组，2–8 个唯一 id，加 `target`（id）。少于 2 输入为 `E_AGGREGATE_ARITY`，多于 8 为 `E_LIMIT`；重复为 `E_DUPLICATE_REF`；`target` 出现在输入中为 `E_VIA_INVALID`（引用角色非法）。
- 每个引用必须指向同一图表内的节点（`E_DANGLING_REF`）。每个节点至少被引用一次（`E_UNUSED_NODE`）；两者合起来保证节点集合恰好等于原语引用的集合，没有隐藏多余节点。
- 无法表达环路：`cause` 与 `flow` 是单向路径（`from → to`，可选 `from → via… → to`），`aggregate` 是多对一。

### 2.3 校验结果与错误规则

```js
validateDocument(spec) // -> { ok, errors: [{ code, path, message }] }
```

当且仅当 `errors` 为空时 `ok` 为 `true`。路径为相对文档的 JSON Pointer 字符串（如 `/figures/0/nodes/1/id`）。校验是完备的：对任意 JSON 值都不抛错。错误按 `path`、`code`、`message` 字典序排序，因此不依赖对象键顺序，输出确定。错误码与路径是稳定 API，消息是面向人的说明。

| 错误码 | 含义 |
| --- | --- |
| `E_NOT_OBJECT` | 根或应为对象的嵌套值不是对象。 |
| `E_UNKNOWN_FIELD` | 该层模型不允许的属性。 |
| `E_REQUIRED` | 必需字段缺失、必需文本裁剪后为空，或 `figures` 数组为空。 |
| `E_TYPE` | JSON 类型错误（包括非整数/负数数组下标、节点条目类型错误）。 |
| `E_LIMIT` | 数组数量或字符串长度超出文档上限。 |
| `E_UNKNOWN_PRIMITIVE` | `primitive` 不是 `cause`、`flow`、`aggregate`。 |
| `E_UNSUPPORTED_VERSION` | `schemaVersion` 存在且不为 `1`。 |
| `E_INVALID_ID` | 图表/节点 id 不符合模式。 |
| `E_DUPLICATE_ID` | 全文档有两个图表或节点 id 冲突。 |
| `E_DURATION_RANGE` | `duration` 不是 `[100, 10000]` 内的有限数。 |
| `E_DANGLING_REF` | 引用没有指向图表内任何节点。 |
| `E_SELF_REF` | `cause`/`flow` 的 `from` 与 `to` 是同一 id。 |
| `E_DUPLICATE_REF` | `via` 或 `inputs` 中出现重复 id。 |
| `E_VIA_INVALID` | `via` 为空/包含 `from` 或 `to`；或 `aggregate.target` 也是输入。 |
| `E_AGGREGATE_ARITY` | 汇聚输入少于两个。 |
| `E_UNUSED_NODE` | 声明的节点未被图表引用。 |

源码层错误码（模型校验之外）：`E_INVALID_JSON`、`E_NO_KX_BLOCK`、`E_INVALID_HTML`、`E_NESTED_FIGURE`、`E_UNSUPPORTED_FORMAT`。Markdown 围栏错误使用 `/fences/<index>/...` 路径，HTML 导入错误使用 `/figures/<index>/...`。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. Markdown ```kx 围栏块

- 起始行匹配 `` /^```kx\s*$/ ``、结束行为 `` ``` `` 时识别为围栏块。不识别波浪线围栏。
- 块体是**一份严格 JSON 文档**（与 §2 相同；每块可含一幅或多幅图）。不允许 JavaScript/YAML/注释/尾随逗号。解析器只读 ` ```kx ` 块，其余 Markdown 逐字节保留。
- `compileMarkdown(markdown)` 把每个有效块（含围栏行）替换为该文档的规范 HTML，前后留空行。
- 原子性：任一块为非法 JSON 或校验失败，`ok` 为 `false`、`html` 为未改动的原始输入，并一次性返回全部块错误（绝不静默丢弃或部分改写图表）。
- 无 ` ```kx ` 块 → `ok: false`，`/` 处错误码 `E_NO_KX_BLOCK`。非字符串输入 → `/` 处 `E_TYPE`。Markdown 上限 1 MB；块内文档遵循 §2 限制。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. 规范 HTML 与运行时兼容性

`compile(document)` 返回 `{ ok, html, errors }`。`html` 是规范片段（每幅图一个 `<figure>`，以 `\n` 连接）。出错时 `ok` 为 false、`html` 为空。id 已校验，无需转义；每个文本节点与属性值都做 HTML 转义（`& < > " '`）。

**Cause**（`from` = 源，`to` = 目标）：

```html
<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="a"><span class="kx-node-title">…</span><span class="kx-node-note">…</span></div>
    <span class="kx-node-arrow" aria-hidden="true">→</span>
    <div class="kx-node kx-node--target" id="b">…</div>
  </div>
  <figcaption class="kx-caption">…</figcaption>
</figure>
```

**Flow**：外壳相同；stage 子元素依次为 `from`（`--source`）、箭头、各 `via`（`kx-node--via`）、箭头、`to`（`--target`）。`data-kx-via` 以逗号分隔。
**Aggregate**：stage 为 `kx-motion-stage kx-motion-stage--aggregate`；内部 `<div class="kx-inputs">` 按 `inputs` 顺序放 `kx-node kx-node--input` 节点，随后一个 `aria-hidden` 箭头，再是目标节点 `kx-node--target`；属性为 `data-kx-inputs`（逗号分隔）与 `data-kx-target`。

附加规则：

- 仅当图表声明 `id` 时才输出 `id="<figure.id>"`。全文档 id 唯一保证不与节点 id 冲突。
- 无 `note` 时省略说明 `<span>`；无 `caption` 时省略 `<figcaption>`，此时图表获得由原语与节点标题构成的 `aria-label`（如 `"Cause explanation: a → b"`）。
- `data-kx-duration` 总是有效时长。`data-kx-state` 与 `data-kx-runs` 留给既有运行时。
- 引用在顶层图表内按 `id` 解析；不产生 `[data-kx]` 嵌套。既有 `/assets/kinex.js` + `/assets/explain-motion.css` 必须原样接受该片段（由 happy-dom 运行时测试覆盖）。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. 导出（离线、确定性）

`exportMotion(document, { format })` 对 `html | svg | embed` 返回 `{ ok, output, mime, errors }`；不支持的格式在 `/format` 返回 `E_UNSUPPORTED_FORMAT`。所有导出先校验，出错时 `output: ""`。相同输入 + 格式 + 运行时文件 → 字节一致输出。导出器不写文件；`--out` 由 CLI 处理。

### 5.1 `html` —— 独立离线页面

- 完整的 `<!doctype html>` 文档（`lang="en"`），UTF-8/viewport meta，转义后的 `<title>` 与可选 `<meta name="description">`，可见的文档标题/说明。
- 内联 `<style>`：作用域化的设计 Token 兜底（`:root` + 深色方案）、完整的 `Theme/Website/src/runtime/explain-motion.css` 与少量页面样式。内联 `<script>`：完整的 `Theme/Website/src/runtime/kinex.js`。
- 无外部 URL、字体、图片、import 或网络请求。无 JS 时所有节点与说明可读；有 JS 时既有运行时播放图表（不插入重播按钮）。
- 运行时脚本逐字嵌入；CSS 逐字嵌入并附加兜底 Token 与页面布局。确定性依赖这些入库文件。

### 5.2 `svg` —— 独立无 JS 动效 SVG

- `<?xml version="1.0" encoding="UTF-8"?>` + `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H" role="img" aria-labelledby="kx-title kx-desc">`。唯一允许的 `http://` 是该 SVG 命名空间标识。
- `<title id="kx-title">` 为文档标题，`<desc id="kx-desc">` 为说明或拼接的各图 caption。文档标题/说明也在顶部可见渲染。
- 布局由模型确定性计算（不依赖 DOM）：固定基础宽度 760 px；flow 可扩展以容纳最多 10 个水平节点（节点宽 168、间距 40）；cause 用两张宽卡；aggregate 左侧叠输入、右侧放目标；每幅图包含折行后的说明。纵向位置只由折行数决定，因此跨运行稳定。
- 绘制节点圆角矩形 + 折行 `<text>` 标题/说明、带 `pathLength="1"` 与 `kx-edge` 类的边路径、用声明式 SMIL `<animateMotion>` 移动的 `<circle class="kx-packet">`（无 `<script>`），以及目标处可见的箭头/圆点标记。内联 `<style>` 处理虚线绘制（`@keyframes kx-draw`），并含 `@media (prefers-reduced-motion: reduce)` 关闭动画、显示最终帧（实线边、无包）。
- 所有文本/属性做 XML 转义；无原始 HTML、无 `<script>`、无事件属性、无外部引用或字体。HTML 与 SVG 共享同一个已校验的语义模型，并测试语义一致（相同节点 id/标题/说明与引用边）；二者几何引擎因目标而异（DOM/CSS vs 确定性 SVG 布局），契约不承诺交互 HTML 与 SVG 逐像素一致。

### 5.3 `embed` —— 自包含可嵌入片段

- 是 HTML 片段而非完整文档：根 `<div class="kinex-motion-embed" data-kinex-motion-embed>` 内含作用域化内联 `<style>`（Token 限定在根内、完整运行时 CSS、embed 布局）、带转义标题/可选说明/规范图表的 `<article>`，以及含运行时源码的内联 `<script>`。文档内所有图表都会包含。
- 可直接粘贴进既有 HTML 页面；在插入的图表上运行既有运行时，无外部资源，不设置全局 body/html 样式，不覆盖根之外的页面 Token。多个片段并存安全（运行时用 WeakSet 防重）；无 JS 时仍作为文档内容可读。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. AI / Agent 接口

- **JSON Schema 2020-12**：`CLI/motion/ai/schema/motion-spec.schema.json` 严格描述 §2 模型（`additionalProperties: false`，`oneOf` cause/flow/aggregate），含必需的 `caption`（1–500）、标题/节点/文本上限、id 模式、时长边界；唯一性与文档级规则交给语义校验。`schemaVersion` 允许 `const: 1`。
- **提示词**：`CLI/motion/ai/prompts.js` 导出 `SYSTEM_PROMPT`、`TOOL_DESCRIPTION`、`buildUserPrompt(explanation)`、`buildRepairPrompt(previousJson, errors)`。指令：只输出一个 JSON 对象（绝不输出 HTML）；只用三种原语；让 caption 陈述解释性论断；节点文字简短；校验失败时只修报告路径并重新输出完整对象。
- **Node API**（`CLI/motion/ai/adapter.js`）：`evaluateFixtures(dir)` 运行夹具目录；`createMcpHandler()` 返回纯 JSON-RPC 处理器；`runMcpServer()` 提供 stdio 服务。后端是真正的 `validateDocument`/`compile`/`exportMotion`。
- **黄金夹具**：16 个 JSON 文件（8 有效 + 8 无效），每个信封 `{ "name", "valid", "note", "spec" }`（可选 `expectedError`）。每个夹具同时接受语义校验器、JSON Schema 子集检查器检验；有效用例还做真实编译与三种导出。打印并返回逐用例分类、Schema 结果、错误码与输出字节长度汇总。
- **CLI** `bin/kinex-motion.js`：`validate [file|-]`、`compile [file|-] [--out path] [--type json|markdown|html]`、`export [file|-] --format html|svg|embed [--out path]`、`schema`、`prompt`、`eval [dir]`、`mcp`、`--help`、`--version`。省略 `--type` 时，编译按 `.md`/` ```kx ` 围栏判为 Markdown，按 `<... data-kx` 判为 HTML 导入，否则为 JSON。退出码：0 成功，1 校验/导出/评测失败，2 用法或 I/O 错误。`validate` 总向 stdout 打印 `{ok, errors}` JSON；`eval` 打印 JSON 汇总；`schema`/`prompt` 打印其工件。编译/导出失败把 `{ok:false, errors}` 打印到 stderr；`mcp` 的 stdout 专供协议，诊断写 stderr。
- **MCP stdio**：换行分隔 JSON-RPC 2.0（也接受 `Content-Length` 分帧消息）。支持 `initialize`（protocolVersion `2024-11-05`，serverInfo `kinex-motion` 带包版本，capabilities.tools）、`notifications/initialized`（不回复）、`ping`、`tools/list`、`tools/call`。工具：`kinex_motion_validate` `{spec}` → `{ok, errors}`；`kinex_motion_compile` `{spec}` → 规范 HTML 文本；`kinex_motion_export` `{spec, format}` → 产物文本。校验失败是 `isError: true` 的普通工具结果，不是协议崩溃。
- **Node 公开 API**（`CLI/motion/index.js`）：`validateDocument`、`validateSpec`（别名）、`compile`、`compileMarkdown`、`importMotionHtml`、`exportMotion`、`normalizeDocument`（内部用归一化副本），常量 `PRIMITIVES`、`DEFAULT_DURATION`、`MIN_DURATION`、`MAX_DURATION`、`SCHEMA_VERSION`，并重新导出 AI 的 `evaluateFixtures`/`createMcpHandler`。`CLI/motion/cli.js` 导出 `runCli(argv, io)` 供测试使用。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 7. 模块布局与边界

```
bin/kinex-motion.js                 CLI 入口
CLI/motion/index.js                 公开 API + 再导出
CLI/motion/core/model.js            常量、校验、归一化
CLI/motion/core/render.js           规范 HTML、转义
CLI/motion/core/markdown.js         ```kx 提取/替换
CLI/motion/core/html-import.js      既有 data-kx HTML -> Document
CLI/motion/export/html.js           独立 HTML
CLI/motion/export/svg.js            独立 SVG
CLI/motion/export/embed.js          可嵌入片段
CLI/motion/export/index.js          exportMotion 分发
CLI/motion/ai/schema/motion-spec.schema.json
CLI/motion/ai/schema-check.js       零依赖子集 JSON Schema 检查器
CLI/motion/ai/prompts.js
CLI/motion/ai/adapter.js            夹具、MCP 处理器/服务
CLI/motion/cli.js                   CLI 实现
Theme/Website/src/runtime/          解释动效运行时与样式
tests/                              动效核心/导出/AI/对抗性测试与夹具
docs/MOTION-LAYER.md（本文）, docs/MOTION-LAYER.zh.md
docs/MOTION-AI.md, docs/MOTION-AI.zh.md
docs/research/explanation-layer.md, docs/research/explanation-layer.zh.md
```

核心不依赖导出/AI；导出依赖核心；AI 适配器与 CLI 组合核心 + 导出。HTML 导入读取 `.kx-node-title` / `.kx-node-note`（或旧 `.kx-node-meta`），裁剪文本、折叠含换行的空白串，并保留内部空白，使规范 HTML 精确往返。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 8. 安全与无障碍基线

- **无原始 HTML**：规范字段为纯文本；所有 HTML/XML 输出构造时转义。不使用来自规范的 `innerHTML`、`eval`、动态 import 或原始 URL 属性。id 符合严格模式，是唯一插入 `id` 与 `data-kx-*` 属性的值。时长是已校验的有限数。
- **无外部加载**：所有离线产物不含外部链接、字体、图片、脚本或 CSS import/URL（SVG 命名空间 URI 除外）。内联运行时/CSS 只来自入库文件。
- **敌意输入**：`__proto__`/`constructor`/未知键被拒绝；超大数组/字符串、非对象值、NaN/Infinity、错误类型或畸形 JSON 绝不抛错、绝不挂起（上限 + Markdown 原子失败）。
- **无障碍**：caption 是可见论断，推荐处处填写且 AI Schema 强制；独立文档有标题与说明；SVG 为 `role="img"` 并带 `<title>`/`<desc>` 与可读文本；箭头为 `aria-hidden`；减弱动效媒体查询同时关闭交互运行时与 SVG 的动画；无 JS 读者仍获得全部节点文本与说明。播放在相交时自动触发，不插入重播按钮。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 9. 杀手级演示与交付集

1. **重试风暴**（`cause`）：一次慢查询 → 30 秒故障；说明指出重试策略才是原因。输出：独立 HTML + 无 JS SVG + embed。
2. **缓存读取究竟去了哪**（`flow`）：浏览器 → CDN 边缘（未命中）→ 应用服务器 → 数据库；说明点名绕行才是成本。输出：独立 HTML + 无 JS SVG。
3. **第 32 周注册为何跌 18%**（`aggregate`）：四路输入（暂停投放、4.1s LCP、定价页 404、假期周）→ 注册 −18%；说明指出无单一主因。输出：独立 HTML + 无 JS SVG。
4. **AI 生成 → 校验 → 修复 → 导出故事**：含悬空 `gc` 引用与时长 12000 的无效输出被错误码拒绝；修复后的文档通过校验并导出同样三种格式。由于 JSON Schema 同样强制时长边界，无效文件既 Schema 无效也语义无效；提供方 Schema 循环与本地校验器一致。修复报告记录真实错误列表与最终校验结果。

所有产物由真实 CLI 生成（非手写），可离线打开；每幅图的 caption 给出 10 秒结论。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 10. 验收与验证矩阵

| 领域 | 检查项 |
| --- | --- |
| 模型/校验器 | 三原语有效；上表每个错误码都被触发；确定性排序错误；敌意值不抛错；上限；id；全文档唯一性。 |
| 规范 HTML | 每种原语精确结构；转义；类/属性；无嵌套 `data-kx`；happy-dom 下既有 `KinexMotion.inspect/play` 接受（含减弱动效）。 |
| Markdown | 多围栏；围栏外内容保留；替换 HTML；无效块原子失败 + `E_NO_KX_BLOCK`；非法 JSON。 |
| HTML 导入 | 全部原语规范 → 文档 → 规范精确往返；嵌套/重复/悬空错误。 |
| 导出 | html/svg/embed 无外部 URL；SVG 无 `<script>` 且有 `<title>`、`<desc>`、CSS 动画、减弱动效规则、`<animateMotion>`；embed 作用域化；确定性（字节一致）；敌意转义；无 JS 文本存在；独立 HTML/embed 的 happy-dom 运行时冒烟。 |
| AI | Schema 文件可解析；有效夹具通过 Schema 子集检查器；无效夹具区分 Schema/语义失败；16 个黄金夹具；评测器通过；提示词导出字符串；MCP 处理器与 stdio 工具调用可用。 |
| CLI | 空临时目录、无 `site.json` 下所有命令可运行；退出码；`--out`；stdin；schema/prompt；eval。 |
| 演示 | 源规范经 CLI 编译；生成文件与确定性重跑一致；索引仅链接本地文件；AI 修复报告与真实校验输出一致。 |

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 11. 版本化、扩展与回滚

- `schemaVersion: 1` 是 M1 契约。未知顶层字段即错误。
- **新增原语**必须同时具备：模型/校验规则、Schema、规范渲染器、全部三种导出器、夹具/测试与文档——不允许自由扩展。
- 回滚：新实现位于 `CLI/motion/**`、`bin/kinex-motion.js`、`tests/` 与演示目录；移除这些并从备份恢复共享文件即可回到 M1 之前状态。
- 未来版本只能在新的 `schemaVersion` 下增加字段或原语；版本 1 的校验器拒绝未知字段而不猜测。
