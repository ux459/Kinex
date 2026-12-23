# 解释层：研究备忘录（M1）

**目的。** M1 的输入：一套独立、可验证的解释性动效规范与编译器、AI/Agent 接口、离线导出，以及一个杀手级演示。范围包括：已有方案、Kinex 应占据的生态位、证明它的三个演示，以及 M1 的度量方式。可执行规范见 `docs/MOTION-LAYER.md`；本文不改动现有 Kinex 行为。

## 0. 结论摘要

- 现有工具分成两类：**声明式但语义空洞**（Mermaid、Graphviz、SMIL、Lottie）与**表达力强但不可验证的代码**（D3、Motion Canvas、Manim、Remotion、v0）。二者都不校验*解释含义*，也不编译为**确定性、离线、静态的产物**——这就是空白。
- 内容单元应当是**解释性论断**（A 导致 B；A 经 B 流向 C；A、B、C 汇聚成 D），而不是图形、时间轴或关键帧。
- 闭合词表 + 严格 Schema + 语义校验让 AI 动效变得**可评审**；三个演示（每种原语一个）加上一条「生成 → 校验 → 修复 → 导出」的完整故事即可证明。

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 1. 已有方案与竞品

| 工具 / 格式 | 输入模型 | 解决的问题 | 可验证 / 离线 / 对 AI 友好 | 留下的缺口 |
| --- | --- | --- | --- | --- |
| **Mermaid** | 文本 DSL 转 SVG（[文档](https://mermaid.js.org/syntax/flowchart.html)） | Markdown/PR 中快速画图；LLM 熟悉 | 仅语法与结构检查；静态 SVG 可离线；LLM 友好 | 边只是*关系*，不是带机制的论断；无时间、无动效 |
| **Graphviz DOT / D2** | 声明式图、自动布局 | 大图确定性布局 | 确定性且离线；无 Schema | 布局解决了，语义没有：无角色、无先后 |
| **D3 / Observable** | 命令式 JS、数据绑定（[d3js.org](https://d3js.org/)） | 任意定制可视化 | 无 Schema、无校验器；需要 JS 运行时；AI 能写但无人能验 | 输出是*代码*；正确性只能靠运行看出 |
| **Motion Canvas** | TypeScript 生成函数、Canvas、编辑器 + Vite 预览（[motion-canvas.io](https://motion-canvas.io/)） | 精确的代码驱动动画与视频 | 无语义校验；产出视频帧而非文档；LLM 写的 TS 常在运行时失败 | 无声明契约、无离线产物、无语义 |
| **Manim** | Python 场景，「解释性数学视频的动画引擎」（[文档](https://docs.manim.community/en/stable/tutorials/quickstart.html)） | 一流的教学*数学*动画 | 重型流水线（LaTeX、ffmpeg）；输出 MP4；AI 写的 Python 不可验证 | 是视频不是文档；无原语；无构建期校验 |
| **Remotion** | React 组件经无头浏览器转 MP4（[remotion.dev](https://www.remotion.dev/)） | 规模化、参数化视频生成 | 近似确定性但需要浏览器 + ffmpeg；无 Schema | 只有视频；沉重；无解释模型 |
| **Lottie / Rive** | 设计师 JSON，有正式规范与 JSON Schema（[Lottie](https://lottie.github.io/lottie-spec/)）；Rive：二进制 + 状态机（[Rive](https://rive.app/blog/rive-as-a-lottie-alternative)） | 设计师制作的高效率 UI 动效 | Lottie 可 Schema 校验且离线；语义只是关键帧；AI 没有语义目标 | 追求视觉还原，不是解释；没有说明*为什么* |
| **SVG SMIL / WAAPI** | 声明式 `<animate>` 或命令式 `Element.animate`（[MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API)） | Web 上零依赖动效 | 离线；无 Schema、无错误模型；写坏的动画静默失败 | 停留在原语层：无语义、无校验、无布局 |
| **AI 生成式 UI / 动画** | 提示词生成 React 或动画代码，如 [v0](https://v0.app/) | 快速构思、一次性原型 | 约束 JSON Schema 可行（[Structured Outputs](https://openai.com/index/introducing-structured-outputs-in-the-api/)），但含义未验证 | 无领域模型，无 validate/compile/export 闭环 |

**一句话说清空白。** 声明式格式（Mermaid、DOT、SMIL、Lottie）让机器能查*语法*，却查不出画面*主张*了什么；代码类工具（D3、Motion Canvas、Manim、Remotion、v0）表达力强，但只能运行起来才看得出对错，且产出视频或应用代码而非文档。中间缺失的是：**解释性论断的闭合词表** + 形式化 Schema + 拒绝无意义图表的校验器 + 产出确定性、离线、静态产物的编译器——这就是 Kinex 的生态位。

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. Kinex 的定位

### 2.1 生态位

**经过验证的解释性动效**，而不是通用动画：

> Kinex 把一段解释变成机器校验过的因果、路径或组成论断，并编译成即使关闭 JavaScript 依然可读的静态产物。

- **闭合词表。** 只有 `cause`、`flow`、`aggregate`。没有关键帧、缓动曲线或任意 CSS/JS。新增原语必须同时提供 Schema、校验器、导出器与测试，绝不放开自由扩展。
- **意义优先。** 每幅图都配有用文字陈述论断的说明（caption）；动效是增强，绝不单独承载意义。
- **宿主无关内核。** 编译器与 CLI 不依赖 `site.json`；Kinex 只是参考宿主（现有 `explain-motion` 插件），不是必需条件。
- **构造即确定。** 相同规范输入，产出字节一致的产物。

### 2.2 使用者

- 撰写故障复盘、架构说明、「为什么这么慢」页面的**文档与 DevRel 工程师**。
- 需要能经受打印、PDF 与无 JS  reader 的动效的**技术写作者与课程作者**。
- **构建文档的 AI Agent**（Copilot、Cursor、Claude Code、MCP 客户端）：需要一个明确的目标格式。
- 要求动效可评审、可 diff、可保障无障碍的**设计系统团队**。

### 2.3 为什么 AI/Agent 需要严格 Schema、校验与确定性导出

1. **闭合词表缩小失败空间。** 三个原语加必填字段，输出短小且可评审；自由动画代码只能靠肉眼看。
2. **校验必须廉价且完备。** Schema 加语义检查（悬空引用、重复 id、环路、时长上下界、数量上限）毫秒级完成、无需浏览器，Agent 可以循环：生成 → 读错误码 → 修复 → 再校验。
3. **确定性导出让 AI 输出可评审。** 字节一致的产物带来真实 diff 与黄金快照，「模型重新生成了」不再成为全部重读的理由。
4. **离线静态产物才是可信终点。** 文档、PDF、邮件、隔离内网机器与减弱动效用户，都需要不依赖运行时、CDN 或渲染农场的产物。
5. **接口已是标准。** [Structured Outputs](https://openai.com/index/introducing-structured-outputs-in-the-api/) 把生成约束在 JSON Schema 内，[MCP](https://modelcontextprotocol.io/) 是工具面；因此 M1 交付一份 JSON Schema、一个 `validate` 工具、一个 `compile`/`export` 工具。

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. 杀手级演示

每个演示都是一条*论断*，不是一张图：`node(id: title)`，`->` 的边标签写明机制。

### 演示 1：「重试风暴」（`cause`，归因）

- **解释：** 故障由重试策略造成，而不是触发它的慢查询；直觉会怪数据库，图表把责任挪回正确位置。
- **结构：** `slow("One slow query", note: "1s instead of 40ms")` -> `outage("30s outage")`，边标签 `"retries x3, no jitter"`。
- **结论（10 秒）：** 「一秒的慢，因为每个客户端都重试，变成了三十秒。」
- **胜过文字/图表之处：** 延迟折线图只显示尖峰，不说明*谁*造成的；一支箭头就是论点。

### 演示 2：「一次缓存读取到底去了哪」（`flow`，路径）

- **解释：** 一条过期缓存不是多一次查询，而是绕过两跳额外路径，那 900ms 正藏在绕行里。
- **结构：** `browser("Browser")` -> `edge("CDN edge", note: "miss")` -> `app("App server")` -> `db("Database")`；途经点是 `edge, app`，说明点名主导跳。
- **结论（10 秒）：** 「未命中没有增加一次查询，而是增加了一整趟穿过技术栈的往返。」
- **胜过文字/图表之处：** 各跳耗时的柱状图掩盖了让代价叠加的先后顺序。

### 演示 3：「第 32 周注册为什么跌了 18%」（`aggregate`，组成）

- **解释：** 没有单一原因；四路输入汇聚，其中两路在同一几天重叠，修掉最吵的那个也 recovery 不到一半。
- **结构：** 输入 `ads("Paid ads paused", note: "-6%")`、`lcp("Landing page 4.1s LCP", note: "-4%")`、`err("Pricing page 404", note: "-5%")`、`season("Holiday week", note: "-3%")` -> 目标 `drop("Signups -18%")`，边标签 `"four inputs, overlapping in time"`。
- **结论（10 秒）：** 「不是一件事；两个原因时间重叠，且都不占多数。」
- **胜过文字/图表之处：** 折线图诱发单因叙事；只有汇聚原语能表达*多对一*。

### 演示 4（完整故事）：AI 生成 → 校验 → 修复 → 导出

请求：「解释周二结账 p99 为什么翻了三倍。」Agent 输出规范 JSON，绝不输出 HTML：

```json
{ "kx": 1, "primitive": "aggregate", "title": "Why checkout p99 tripled",
  "nodes": [
    { "id": "pool",  "title": "Pool capped at 20", "note": "changed Monday" },
    { "id": "cache", "title": "Cache cold after deploy" },
    { "id": "p99",   "title": "p99 3x" } ],
  "link": { "inputs": ["pool", "cache", "gc"], "target": "p99", "label": "three inputs, same hour" },
  "caption": "A smaller pool and a cold cache multiplied queueing.", "duration": 12000 }
```

校验器无需浏览器即可拒绝它，并返回稳定、可修复的错误码：

```json
{ "ok": false, "errors": [
  { "code": "E_DANGLING_REF", "path": "link.inputs[2]", "message": "unknown node id \"gc\"" },
  { "code": "E_DURATION_RANGE", "path": "duration", "message": "must be 100..10000" } ] }
```

Agent 补上缺失节点、设 `duration: 1400`、重新校验、编译并导出三种产物（独立 HTML、无 JS 动效 SVG、可嵌入播放器）以及规范 `data-kx` HTML；PR diff 显示的是*论断*在变化，而不是一大坨动画代码。

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. 成功指标与风险

### 4.1 M1 指标（可测，不掺水分）

| # | 指标 | 目标 | 测量方式 |
| --- | --- | --- | --- |
| 1 | 黄金语料 | ≥16 个用例（8 有效、8 无效）100% 通过，每个无效用例恰好产出预期错误码，零异常抛出 | `node --test tests/motion-*.test.mjs` |
| 2 | 确定性 | 任意语料规范编译两次 SHA-256 一致；3 原语 × 3 格式 = 9 产物，单命令、字节稳定 | 测试内哈希比对 |
| 3 | 离线纯净 | 零外部引用（`http://`、`https://`、`@import`、远程 `url(`、`<script src>`）；`file://` 且禁用 JS 时，所有节点标题与说明可见 | Grep 断言 + 人工审计 |
| 4 | 往返一致 | 规范 HTML → 解析 → 归一化规范，对所有有效用例等于输入 | 单元测试 |
| 5 | 无障碍 | 每个导出都有可访问名称与文本兜底；减弱动效呈现最终帧，状态 `done` | happy-dom 测试 |
| 6 | Agent 修复闭环 | 8 个预置单缺陷规范仅凭错误码在 ≤1 次尝试内修复；Schema + 指令 ≤4 KB | 脚本化夹具运行 |
| 7 | 敌意输入 | 12 个注入用例（script 标签、引号、`javascript:`、SVG `<text>`、双向字符）被转义，无可执行标记 | 单元测试 |
| 8 | 回归 | 既有 39 项测试通过；示例站点 `check` / `build` 对无图表页保持不变 | `npm test` + 示例站点运行 |

### 4.2 风险与反模式

- **R1 布局确定性。** 运行时测量渲染盒，离线 SVG 没有 DOM。预览与导出必须共用同一套确定性布局，否则会漂移。
- **R2 契约漂移。** JSON Schema、校验器、编译器与文档容易分叉；黄金语料同时检查实现与文档，文档示例由测试解析。
- **R3 校验表演。** Schema 合法仍可能毫无意义（说明只是复述节点标题、边标签写着「导致」）：要求有信息量的标签、lint 警告、演示人工评审。
- **R4 原语膨胀。** 要求增加分支/环路/层级或关键帧的压力会同时涌来；拒绝它们才让这一层保持可验证。新增原语 = 模型 + 校验器 + 导出器 + 测试。
- **R5 安全。** 规范文本来自不可信输入：构造时转义，不允许原始 HTML 字段，不允许 URL 属性，属性白名单，节点/引用数量设上限。
- **R6 滑向视频。** 视频需要渲染农场，属于 Manim/Remotion 的地盘；M1 止步于文档与可嵌入产物。
- **R7 AI 过度生成。** 上限（如 ≤12 节点、≤20 引用）以校验错误强制执行，不静默截断。
- **反模式：** 通用动画运行时；让模型输出 HTML 而非规范 JSON；只做 Schema 校验；导出需要浏览器；产物带运行时依赖；把它定位成「又一种画图格式」——要以论断开场，而不是以图片开场。

<p align="center"><img src="../assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. 参考

- Mermaid：https://mermaid.js.org/syntax/flowchart.html ｜ D3：https://d3js.org/
- Motion Canvas：https://motion-canvas.io/ ｜ Remotion：https://www.remotion.dev/ ｜ Manim：https://docs.manim.community/en/stable/tutorials/quickstart.html
- Lottie 规范：https://lottie.github.io/lottie-spec/ ｜ Rive：https://rive.app/blog/rive-as-a-lottie-alternative
- WAAPI（MDN）：https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API
- SVG `<animate>`（MDN）：https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/animate
- Structured Outputs：https://openai.com/index/introducing-structured-outputs-in-the-api/ ｜ MCP：https://modelcontextprotocol.io/
- v0：https://v0.app/ ｜ 项目上下文：`README.md`、`docs/EXPLAIN-MOTION.md`、`docs/ARCHITECTURE.md`
