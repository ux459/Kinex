# 任务板 — Kinex AI 解释层 M1

> 唯一进度事实源。Lead 独占写；队友向 Lead 报告变更与证据。
> 根任务书：`docs/workflow/tasks/KX-M1-ai-explanation-layer.md`。未注明的用时为估算。
>
> **说明**：本板记录 KX-M1（2026-12-20）。表中与下方进展里的 `180/180`、`39/39`、`6 页`、`8 个测试文件` 都是**当时**的实测数字，保留为历史证据；现状为 219 项测试 / 15 个测试文件 / 示例站 18 页，v0.1.4 与 v0.1.5 的交付见 `audit/` 与 `docs/ARCHITECTURE.md` 里程碑表。

| ID | 标题 | 安排（一行速记） | 父任务/来源 | 写范围 | 依赖 | 主责 | 状态 | 断点 | 用时 | 证据 |
|---|---|---|---|---|---|---|---|---|---|---|
| KX-M1 | Kinex AI 解释层 M1 | S0→S6 · 审计:源码级+交叉复审 · 验证:npm test+独立CLI+离线产物+回归 · 时间盒:每子任务≤0.5d · 重排:范围/依赖/风险/同处两次失败 | — / 用户 | Lead 负责工作流与共享文件；其余按子任务 | — | lead | 完成 | 全部子任务完成；独立验收通过（`docs/workflow/audit/KX-M1.md`）；最终门禁 180/180；无阻塞 | 墙钟约 6h53m（含会话中断；接手后集中约 25–35min，估） | 任务书；`npm test` 180/180；示例站 check/build；空目录 CLI；演示重生成一致；文档 16 链接无断链；无新增依赖 |
| R1 | 调研先例并提出杀手级演示 | S1 调研 · Lead 评审 · 0.25d（估） | KX-M1 / 拆分 | `docs/research/explanation-layer.md` | — | researcher | 完成 | 已交付 180 行英文调研；Lead 已审阅，结论供 RFC 采用 | 实际约 11 分钟 | `docs/research/explanation-layer.md` |
| A1 | 写独立规范与架构 RFC | S1→S2 · Lead 五问自审 · 0.25d（估） | KX-M1 / 拆分 | `docs/MOTION-LAYER.md` | R1 | lead（原 architect 耗尽上下文未产出，已改派） | 完成 | RFC 已落盘；可行/合理/完整/可维护/优越五问通过；待实现验证 | 损失约 9 分钟 | `docs/MOTION-LAYER.md` |
| C1 | 实现核心模型、校验、```kx 编译与 CLI | S3→S4 · 单测+源码审查 · 0.5d（估） | KX-M1 / 拆分 | `src/motion/core/**`、`src/motion/index.js`、`src/motion/cli.js`、`bin/kinex-motion.js`、`tests/motion-core.test.mjs` | A1 | lead（原计划 core-engineer，Lead 直接实现以赶并行窗口） | 完成 | 核心+CLI+index+bin 已落地并验证；core-tester 发现 2 个导入契约问题，已修（内部空白保留、legacy `.kx-node-meta` 兼容；runtime CSS 加 `.kx-node-note` 别名）；空 `figures` 统一 `E_REQUIRED`（D-006） | — | `tests/motion-core.test.mjs` 96/96；`tests/motion-cli.test.mjs` 14/14；规范与测试已同步 |
| C2 | 实现独立 HTML、无 JS 动画 SVG、嵌入导出 | S3→S4 · 导出测试+离线产物检查 · 0.5d（估） | KX-M1 / 拆分 | `src/motion/export/**`、`tests/motion-export.test.mjs` | C1 | export-engineer | 完成 | HTML/SVG/embed 三种确定性导出与离线/安全/happy-dom 测试完成；SVG 无脚本、动画+reduced-motion | — | `node --test tests/motion-export.test.mjs` 10/10 通过（含 happy-dom 运行时冒烟） |
| I1 | 定义 AI JSON Schema、提示词、黄金样例 | S3→S4 · schema/样例校验 · 0.25d（估） | KX-M1 / 拆分 | `src/motion/ai/schema/**`、`src/motion/ai/prompts.js`、`src/motion/ai/schema-check.js`、`tests/fixtures/motion-ai/**` | A1 | ai-engineer | 完成 | schema 3914B、SYSTEM_PROMPT 1785B、16 个黄金样例；8 合法/8 非法，含 1 个 schema-only 非法；子代理已自检 | — | 16 样例经 schema-check+核心校验验证；4 个语义非法样例符合 schema 属预期 |
| I2 | 实现 AI/Agent 适配并跑通黄金样例 | S3→S4 · 全部样例经真实编译器+协议测试 · 0.25d（估） | KX-M1 / 拆分 | `src/motion/ai/adapter.js`、`tests/motion-ai.test.mjs`、`docs/MOTION-AI.md` | I1、C1、C2 | ai-engineer | 完成 | `evaluateFixtures`、MCP handler/stdio（newline 与 Content-Length 分帧）与修复故事测试已交付；`docs/MOTION-AI.md` 完成 | — | `tests/motion-ai.test.mjs` 9/9；`eval` 16/16；`docs/MOTION-AI.md` |
| D1 | 起草杀手级演示内容与叙事 | S3 内容草稿 · Lead 评审 · 0.25d（估） | KX-M1 / 拆分 | `examples/explanation-layer/**`（仅 JSON 源内容） | A1 | demo-writer | 完成 | 3 个演示 + AI 修复前后 spec 已交付；Lead 冒烟通过（含 invalid 两项预期错误）；路径/时长契约已同步 RFC §9 | — | `examples/explanation-layer/specs/*.json`、`ai/*.json`、`ai/request.txt` |
| D2 | 生成演示产物并同步定位文档 | S3→S4 · 真实 CLI 产出+文档评审 · 0.25d（估） | KX-M1 / 拆分 | `examples/explanation-layer/**`、`README.md`、`docs/ARCHITECTURE.md`、`docs/EXPLAIN-MOTION.md` | D1、C2、I2 | demo-writer | 完成 | 3 组演示产物、AI 修复故事、`index.html`、示例 README 已交付；README 与 ARCHITECTURE 的 KX-M1 章节由 Lead 终审 | — | `examples/explanation-layer/`；重生成 12 产物+2 报告+画廊逐字节一致；README/ARCH §8.1 |
| L1 | 集成共享入口与包元数据 | S3→S4 · diff 审查+冒烟测试 · 0.1d（估） | KX-M1 / 拆分 | `package.json`（Lead 主笔，改前备份） | C2、I2、D2 | lead | 完成 | `package.json` 已含 `kinex-motion` bin；本轮 package.json 与 lock 均未改动（与备份无差异）；共享文档终审通过 | — | `diff` package.json/lock 无差异；`node bin/kinex-motion.js --version` 输出 0.1.1 |
| V1 | 独立验收与回归审计 | S4→S5 · 对抗测试+完整报告 · 0.5d（估） | KX-M1 / 拆分 | `tests/motion-adversarial.test.mjs`、`docs/workflow/audit/KX-M1.md` | L1 | verifier | 完成 | 4 项红对抗测试已修复；全量 180/180；空目录 CLI、示例站回归、产物重生成、链接检查通过；验收报告落盘 | — | `tests/motion-adversarial.test.mjs` 12/12；`docs/workflow/audit/KX-M1.md` |
| F1 | 修复对抗测试与空 `figures` 错误码 | S4 审计回流 · 原问题等级:高 · 验收:红测转绿且错误码三处一致 · 派生层级:1 | V1 / 审计（`docs/workflow/audit/KX-M1.md`，2026-12-20） | `tests/motion-adversarial.test.mjs`、`src/motion/core/model.js`、`tests/motion-core.test.mjs`、`docs/MOTION-LAYER.md` | V1 | lead（verifier 报告，Lead 修复） | 完成 | 3 项断言改用 DOM 属性解析/正确预期，删除无意义断言；空 `figures`=`E_REQUIRED`（D-006）；核心+对抗 108/108 | — | D-006；`node --test tests/motion-adversarial.test.mjs tests/motion-core.test.mjs` 108/108 |

## 未决事项

- 无阻塞。后续候选（不在本轮）：真实浏览器/真机视觉验收、npm 发布、git 基线（均需用户决定）。
- 旧 `.agent-teams` 属已移除插件，本计划不使用。

## 进展记录

- 2026-12-20：已安装规程后，落盘任务书、反馈日志与任务板；未开始改源码。
- 2026-12-20：曾被要求工作流文档也改英文；随后用户豁免 `docs/workflow/` 该规则，本轮四份工作流文档改回中文。
- 2026-12-20：用户确认按时间线执行全部任务并要求实时更新。共享文件已备份；基线 `npm test` 39/39 通过（21.7s）。
- 2026-12-20：A1 RFC 完成（architect 耗尽上下文未产出，Lead 接管）；R1 调研完成；D1 演示源内容完成；I1 AI 契约完成。
- 2026-12-20：核心 model/render/markdown/html-import 写完并冒烟通过：三演示 spec 校验→规范化→canonical HTML→HTML 导入往返一致；AI 无效 spec 返回 E_DURATION_RANGE + E_DANGLING_REF；修复 spec 通过。Lead 已写 CLI/index/bin 骨架并给 package.json 加 `kinex-motion` bin（备份在 `/tmp/kinex-m1-backup/`）。
- 2026-12-20：C2 导出与 I2 AI 适配并行进行；V1 待全部集成后独立验收。
- 2026-12-20：C1/C2 完成。core 测试 96/96、导出测试 10/10、CLI 测试 14/14 通过；`src/runtime/explain-motion.css` 加 `.kx-node-note` 别名（备份 `/tmp/kinex-m1-backup/explain-motion.css`）。D2 已派 demo-writer；I2 适配中。
- 2026-12-20：接手核验：`npm ci` 完成（111 包）；zip 未保留可执行位，已恢复 `bin/kinex*.js` 与示例 `build.mjs` 的执行位；基线全量 180 项中 4 项对抗测试红。
- 2026-12-20：F1 完成：空 `figures` 统一 `E_REQUIRED`（D-006）；3 项对抗测试改用解析后属性断言与正确预期，删除 `assert.ok(true)`；核心+对抗 108/108。
- 2026-12-20：补齐 `docs/MOTION-AI.md`、`examples/explanation-layer/README.md`；README 新增 KX-M1 章节、8 个测试文件、布局与交付说明；ARCHITECTURE 增 §8.1、CLI 与里程碑；文档链接 16 个无断链。
- 2026-12-20：最终门禁：`npm test` 180/180（约 20.0s）；空目录独立 CLI validate/compile/export/schema；`examples/blog` check 6 页无问题、临时副本 build 6 页；演示重生成逐字节一致；无新增依赖、无 commit/push。
- 2026-12-20：V1 独立验收通过，审计报告与复盘落盘（`docs/workflow/audit/KX-M1.md`、`docs/workflow/review/2026-12-20.md`），经验沉淀 `practices/004`；KX-M1 完成。
