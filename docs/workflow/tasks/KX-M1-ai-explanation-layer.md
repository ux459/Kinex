# 任务：Kinex AI 解释层 M1（独立内核 + AI 接口 + 杀手级演示）

## 调度安排
- **速记（一行）**：`S0→S6 | 审计:源码级+短测+交叉复审 | 验证:npm test+独立CLI真跑+离线产物+既有check/build回归 | 时间盒:当前仅策划；实施每子任务≤0.5d | 重排:范围变/风险命中/到点/同处两次失败 | 并行:Lead+≤3子代理`
- 入口段：S0；用户确认后从 S1 调研与策划开始
- 覆盖段：S0→S6（S1 调研、S2 任务书评审与细化、S3 实现、S4 审计、S5 门禁与真实路径验证、S6 复盘）
- 审计深度：源码级 + 短测；风险改动交叉复审；M1 出口独立验收
- 验证范围：`npm test`；独立 CLI 在无 `site.json` 的临时空目录真跑；离线打开导出 HTML/SVG；恶意输入/XSS/转义、可访问性、reduced-motion；既有测试与可用示例站回归
- 时间盒与节奏：本轮只落策划并请用户确认；确认后每个子任务 ≤0.5 天，到点先请用户确认「继续 / 延长 / 先交付」
- 并行 / 组队：Lead 负责调度、质量门与共享文件；子代理写范围互斥，最多 3 条并行主线；`package.json`、README、ARCHITECTURE 由单一主笔写入
- 记录位置：本任务书；`docs/workflow/board.md`；`docs/workflow/decisions.md`；`docs/workflow/feedback/2026-12-20.md`；`docs/workflow/audit/KX-M1.md`；`docs/workflow/review/2026-12-20.md`
- 重新调度条件：验收/范围变化；需要新增依赖；必须改变既有公开行为；共享文件冲突；同一处两次失败；时间盒到点
- 优先级依据：依赖（调研→架构→核心→导出/AI→演示→验收）；有利关系（先定接口/契约减少下游返工）；独立小工作量先清
- 父任务 / 来源：根任务 —；来源：用户提出 Kinex AI 解释层方向并要求团队协作

## 目的
让 AI/Agent 产出**可校验、能解释意图的动效**，而不是随意生成「好看的动画」：先有严格规格和校验，再渲染为可交互页面、独立 HTML、无 JS 动画 SVG 或可嵌入组件。Kinex 从静态优先的建站工具延伸出跨宿主的解释动效层，同时不破坏既有 Kinex 功能。

## 验收标准（可测）
- [x] `docs/MOTION-LAYER.md` 独立规范与架构文档存在并通过评审：三原语模型、JSON/HTML 契约、```kx 语法、校验规则、导出格式、模块边界、AI/Agent 接口、安全与可访问性都有可执行定义。
- [x] 独立核心 `validate/compile` 无需 `site.json` 即可运行：支持 cause、flow、aggregate；校验引用、时长 100–10000ms、重复 ID、非法嵌套/环形引用等；输出 canonical `data-kx` HTML；有单元测试。
- [x] 离线自包含导出可用：独立 HTML、无 JS 动画 SVG、可嵌入播放器/组件；不引用外部字体或资源；具备可访问性标题/描述与 reduced-motion 降级；有测试。
- [x] AI 接口：提供严格 JSON Schema、工具/系统提示词、≥8 个黄金样例（合法与非法）、CLI/MCP 适配；黄金样例经真实校验/编译/导出跑通并记录评测结果。
- [x] 杀手级演示：≥3 个场景（覆盖三种原语）与 1 个 AI 生成→校验→导出故事；`examples/explanation-layer/` 产物由真实命令生成，可离线打开；单个场景能在 10 秒内传达「解释了什么」。
- [x] 文档同步：README 与 `docs/ARCHITECTURE.md` 说明新定位、入口与局限；原有功能文档不丢失。
- [x] 回归与验收：既有 39 个测试通过；`npm test` 全过；既有 Kinex check/build 与示例站回归通过（无示例站则记录实际检查方式）；独立验收报告包含命令与证据并落盘。
- [x] 无新增外部依赖（除非用户单独批准）、无 commit/push、无越界修改。

> 2026-12-20 验收：8 项全部满足；`npm test` 180/180，空目录 CLI 与示例站回归通过；证据与限制见 `docs/workflow/audit/KX-M1.md`。

## 非目标
- 本次不发布 npm 包、不做官网营销站重做、不替换 SSG/主题系统、不做 CMS/后台/账号。
- 不引入 Mermaid 替代品或通用图表库；不安装浏览器或大型运行时。
- 不为「烧 token」堆功能；先交付可被真实用户验证的 M1 闭环。

## 约束与假设
- 技术：Node ESM；优先复用现有依赖；浏览器侧产物必须离线可用；不新增依赖（除非确认）；测试可用现有 `happy-dom`。
- 环境：Android 手机 Ubuntu proot，无可用沙箱；大型安装须先确认；仓库尚无 commit 基线，改共享文件前先备份。
- 关键假设：用户认可「可验证解释动效 + AI 接口」为当前主线；若方向变化，回到 S0 改任务书。
- 协作：已安装的协作插件提供规程、命令与面板，不提供团队调度工具；成员用内置子代理执行，Lead 统一调度并落盘。

## 开工确认（用户确认后才可越过）
- [x] 确认 M1 范围：独立内核 + AI/Agent 接口 + 无 JS 导出 + 演示/文档 + 独立验收；保持现有 SSG 行为不回退。
- [x] 确认约束：不改站点主行为；不新增依赖；不 commit/push；实现范围在 `/root/workspace/Kinex`；演示放 `examples/explanation-layer/`。
- [x] 确认用内置子代理 + 本规程协作，不再使用已移除的团队调度插件。

> 2026-12-20：用户确认按时间线执行全部任务，并在收尾时确认继续。

## 方案要点
- 总体方案：新建独立的 motion 子模块（模型→校验→规范化场景/HTML→导出→AI 接口）与独立 CLI；既有 Kinex 构建/解释动效仍可用，只在需要时薄接入。
- **结构设计（L1/L2）**（最终目录以 `docs/MOTION-LAYER.md` 为准）：
  - 输入适配：JSON 规格 / Markdown ```kx / 既有 `data-kx` HTML。
  - 核心：规范模型、严格校验、错误模型、规范化场景模型。
  - 导出：canonical HTML、独立 HTML、无 JS 动画 SVG、可嵌入播放器/组件。
  - AI 接口：JSON Schema、提示词、黄金样例、CLI/MCP 适配与评测。
  - 宿主边界：独立 CLI 不加载站点配置；已有插件行为不被破坏。
- **扩展与维护成本**：新增原语/输出格式应扩展模型与导出器，不散落进 CLI/校验；AI 契约由 schema 单点约束；日后官网接入只依赖稳定导出 API。
- 实现步骤（L3）：1) 调研与定位 → 2) RFC 与五问评审 → 3) 核心/校验/CLI 与 AI schema、演示内容并行 → 4) 导出层与 AI 适配 → 5) 演示产物与文档 → 6) 独立验收 → 7) 复盘固化。

## 影响面与风险
- 预计新增：`src/motion/**`、`tests/motion-*.test.mjs`、`examples/explanation-layer/**`、`bin/kinex-motion.js`、`docs/MOTION-LAYER.md`、`docs/MOTION-AI.md`、`docs/research/explanation-layer.md`。
- 预计触及共享文件：`package.json`、`README.md`、`docs/ARCHITECTURE.md`、`docs/EXPLAIN-MOTION.md`（单一主笔，改前备份）。
- 风险：AI schema 与编译器漂移；视觉质量不足；范围膨胀；无真实浏览器视觉验收；无 git 基线导致回退风险。
- 缓解：RFC 单点契约 + 契约测试；黄金样例真实跑通；独立验收；共享文件备份；严格写范围；先闭环再打磨。

## 验证方式
- 审计要点：逐条验收；结构、接口、安全、可访问性、错误处理、资源释放、文档同步审计；查全问题后集中返工。
- 短测/回归用例：校验边界、三原语编译、Markdown fence、HTML/SVG 导出、AI schema/黄金样例、XSS/转义、reduced-motion、既有测试与构建。
- CI/CD 门禁（无 CI 时等价）：`npm test`；在空临时目录运行独立 CLI；可用示例站执行既有 `kinex check/build` 回归；离线打开生成产物并记录检查。
- 真机路径：从临时目录生成独立 HTML/SVG 并打开/检查；若没有真实浏览器，明确记录限制并附替代证据。

## 回退方案
- 改共享文件前备份（`*.bak` 或临时目录）；失败时恢复。
- 新功能主要是新增文件；可删除新增模块/CLI/演示产物并还原 `package.json`、README、ARCHITECTURE 回到 M1 前状态。
- 子任务失败两次：回 S1 重新调查或换方案，不继续堆补丁。
