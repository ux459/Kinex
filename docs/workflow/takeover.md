# 接手说明（快照核验）

> 时间：2026-12-20 17:2x（Asia/Shanghai）
> 来源：`/storage/emulated/0/Download/QQ/Kinex.zip`（440,315 字节，206 个条目）
> 解压位置：`/root/workspace/Kinex`
> 本文只记录**本次实际核验**的结果与下一步建议，不代替任务板。
>
> **后续更新（2026-12-20 晚）**：快照中的 4 项红色对抗测试与缺失文档已在收尾中处理；最新状态以 `docs/workflow/board.md` 和独立验收报告 `docs/workflow/audit/KX-M1.md` 为准。
>
> **后续更新（v0.1.5 之后）**：本文是 2026-12-20 17:2x 的接手快照，下面正文里的版本号、插件数、测试文件数和页面数都描述**当时那一刻**。现状为：版本 **v0.1.6**、官方原子插件 **23 个**、测试 **15 个文件 / 219 项**、示例站 **18 页**。读数字时请以标注的「现状」为准。

## 1. 项目是什么

- **Kinex v0.1.1**（快照时的版本；现状 v0.1.5）：静态优先建站工具（Node ESM，要求 Node ≥18）。
- 产物是纯 HTML/CSS；生成物不依赖构建期库。
- 架构：**微内核 + 原子插件**。内核只做找站点、插件注册表、阶段钩子/契约分派、日志；内容、Markdown、模板、主题、设计系统、资源、开发服务器、解释动效、校验、CLI 命令全部是插件。
- 主题：内置 `default`、`paper` 两套；模板为 HTML + LiquidJS。
- CLI：`kinex`（build / dev / serve / check / theme / plugin）；本轮新增 `kinex-motion`。
- 当前主线（M1，未收尾）：**独立动效解释层**，见 `docs/MOTION-LAYER.md`：
  - 文档模型与严格校验（cause / flow / aggregate 三原语）
  - canonical `data-kx` HTML、Markdown \`\`\`kx 块、既有 HTML 导入
  - 离线导出：独立 HTML、无 JS 动画 SVG、可嵌入片段
  - AI/Agent 接口：JSON Schema、提示词、16 个黄金样例、评测、MCP stdio
  - 演示：`examples/explanation-layer/` 三个场景 + AI 修复故事

## 2. 目录速览

```
bin/                  kinex.js、kinex-motion.js
src/kernel.js         内核（注册表 / 钩子 / 构建与检查管线）
src/plugins/          官方原子插件（快照时 16 个；现状 23 个）
src/runtime/          浏览器端 kinex.js + explain-motion.css
src/motion/           独立动效层：core / export / ai / cli
design/default/       共享设计系统 tokens + base
themes/               default、paper
examples/blog/        既有示例站
examples/explanation-layer/   M1 演示源与产物
tests/                8 个测试文件、180 项（快照时；现状 15 个文件 / 219 项）
docs/                 产品文档（英文）；docs/workflow/ 为协作规程产物（中文）
```

## 3. 规程与约束（接手必读）

- 协作规程核心：`AGENTS.playbook.md`（system 布局，`.atp-layout.json` 标记 active）。
  - 默认流程：事件 → 任务 → 调度器；先定可判真假的验收标准，再按风险定安排。
  - 产物落点：任务书 `docs/workflow/tasks/`、任务板 `docs/workflow/board.md`（Lead 独占写）、决策 `decisions.md`、反馈 `feedback/<日期>.md`、审计 `audit/`、复盘 `review/`。
  - 会话工具：`timeline_*` 管理自己的计划；多步工作前先建/复用任务树。
- 语言：面向用户回复中文；一般项目文件英文；`docs/workflow/` 用中文。
- 约束（D-005）：**不新增依赖、不 commit、不 push**，除非用户另行批准；无 git 基线，改共享文件前先备份。
- 共享文件单一主笔：`package.json`、`README.md`、`docs/ARCHITECTURE.md` 等。
- 需求对齐：范围/宏观机制不清处先向用户完整阐述并确认，再实施。

## 4. 任务板状态 vs 实际快照

任务板最后写入 11:09，而文件最新修改到 11:11；**任务板已落后于实际**。

| 项 | 任务板 | 实际核验 |
|---|---|---|
| R1 调研 | 完成 | `docs/research/explanation-layer.md` 存在 |
| A1 RFC | 完成 | `docs/MOTION-LAYER.md` 存在（384 行） |
| C1 核心/校验/CLI | 完成 | `src/motion/core/**`、`src/motion/cli.js` 存在，测试通过 |
| C2 导出 | 完成 | `src/motion/export/**` 存在，测试通过 |
| I1 AI 契约 | 完成 | schema / prompts / 16 fixtures 存在 |
| I2 AI 适配与文档 | 进行中 | adapter（evaluateFixtures / MCP）已实现且测试通过；**`docs/MOTION-AI.md` 仍缺失** |
| D1 演示内容 | 完成 | `specs/*.json`、`ai/*.json` 存在 |
| D2 演示产物与文档同步 | 进行中 | 12 个产物 + 2 个报告 + gallery 已生成且可复现；**`examples/explanation-layer/README.md` 缺失；README/ARCHITECTURE 未同步 M1** |
| L1 集成交付 | 进行中 | `package.json` 已有 `kinex-motion` bin；README/ARCHITECTURE 未见 M1 说明 |
| V1 独立验收 | 待办 | 对抗测试文件已写入但 4 项失败；**`docs/workflow/audit/KX-M1.md`、`docs/workflow/review/2026-12-20.md` 缺失** |

## 5. 本次实测证据（快照当时；数字均指 2026-12-20 那一刻）

环境准备：`npm ci`（111 包，10s）；`chmod +x bin/kinex.js bin/kinex-motion.js examples/explanation-layer/build.mjs`
（zip 未携带可执行权限，原测试因此报 “should be executable”）。

- `npm test`：**180 tests，176 pass，4 fail**（约 22s）。
  - 通过：build 7/7、explain-motion 24/24、motion-ai 9/9、motion-cli 14/14、motion-core 96/96、motion-export 10/10、site-features 8/8。
  - 失败全部在 `tests/motion-adversarial.test.mjs`（该文件即 V1 对抗测试）：
    1. **XSS 测试（约 102 行）**：断言 `/onerror=/i` 不得出现在导出 HTML；但载荷文本已被转义成 `&lt;img ... onerror=alert(1)&gt;`，字面仍含 `onerror=`。是断言过宽（应只检查标签/属性层面），不是逃逸缺陷。
    2. **事件属性测试（约 472 行）**：`/\son[a-z]+\s*=/i` 同样命中已转义文本里的 ` onerror=`；同理为测试问题。
    3. **Markdown 围栏测试（约 403 行）**：期望文档标题 `<b>Not bold</b>` 的转义形式出现在 `compileMarkdown` 结果里；但 canonical HTML 只输出 figure，不输出文档标题（与规范一致）。是测试预期错。
    4. **数量上限测试（238 行）**：`figures: []` 期望 `E_REQUIRED`，实现返回 `E_LIMIT`（`figures must contain 1 to 12 entries.`）。规范对空数组的错误码未明确，**需二选一并统一**。
- `node bin/kinex-motion.js validate examples/explanation-layer/specs/retry-storm.json` → `ok: true`。
- `node bin/kinex-motion.js eval tests/fixtures/motion-ai` → 16/16 通过。
- `node ../../bin/kinex.js check`（examples/blog）→ `Checked 6 pages: no problems found.`（现状 18 页）
- 示例站复制到临时目录后 `kinex build` → 成功生成 6 页。（现状 18 页）
- 在临时副本中重跑 `node examples/explanation-layer/build.mjs` → 产出与仓库内产物 **逐字节一致**（12 artifacts + 2 reports + gallery）。

## 6. 建议接手顺序

1. **处理 4 项红色对抗测试**：先确认错误码约定（空 `figures` 用 `E_REQUIRED` 还是 `E_LIMIT`），修测试断言/实现；不要放宽真实的 XSS 检查。
2. **补齐 I2**：写 `docs/MOTION-AI.md`（schema、prompt、fixtures、eval、MCP 用法与限制）。
3. **补齐 D2/L1**：写 `examples/explanation-layer/README.md`（再生命令）；更新 `README.md`、`docs/ARCHITECTURE.md` 的 M1 定位、入口、局限与测试数；确认版本号是否保持 0.1.1。
4. **更新任务板**：把 R1/A1/C1/C2/I1/D1 状态与证据对齐；I2/D2/L1 按实际更新。
5. **V1 独立验收**：按任务书验收标准逐条核验（含无新增依赖、无越界、离线产物、回归），产出 `docs/workflow/audit/KX-M1.md`；S6 复盘写入 `docs/workflow/review/2026-12-20.md`。
6. 全程不 commit/push；改共享文件前备份到 `/tmp`。

## 7. 常用命令

```sh
cd /root/workspace/Kinex
npm test                         # 完整测试
node bin/kinex-motion.js --help  # 动效层 CLI
node bin/kinex-motion.js eval tests/fixtures/motion-ai
node examples/explanation-layer/build.mjs   # 重新生成演示产物
(cd examples/blog && node ../../bin/kinex.js check)
(cd examples/blog && node ../../bin/kinex.js build)
```
