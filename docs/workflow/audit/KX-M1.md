# KX-M1 独立验收报告

> **历史快照说明**：本报告记录 2026-12-20 KX-M1 收尾时的验收结果，文中 `6 页`、`180/180`、`8 个测试文件` 均为**当时**的数字，不是现状（现状 18 页、219 项、15 个文件）。后续版本已交付的部分见文末 §5 注记。

- **日期**：2026-12-20
- **对象**：Kinex AI 解释层 M1（`/root/workspace/Kinex`，无 git 基线）
- **范围**：任务书 8 项验收标准；源码级审查 + 独立 CLI 冒烟 + 全量测试 + 文档/产物核对
- **环境**：Linux proot（Android / Ubuntu 24.04），Node v24.22.3，`npm ci` 111 包；无浏览器
- **结论**：**通过**。8 项验收标准均满足；无高等级未决项；剩余限制见 §4

## 1. 验收标准逐条结论

| # | 验收标准 | 证据 | 结论 |
|---|---|---|---|
| 1 | `docs/MOTION-LAYER.md` 独立规范与架构文档，覆盖三原语、JSON/HTML 契约、```kx、校验、导出、模块边界、AI、安全与可访问性 | 规范已落地并含 §9 导出契约与 AI 入口；另有 `docs/MOTION-AI.md` 展开 AI 接口 | 满足 |
| 2 | 独立核心 `validate/compile` 无需 `site.json`；三原语、引用/时长/重复 ID/环形引用校验；canonical HTML；单测 | 空临时目录运行通过；`tests/motion-core.test.mjs` 96/96；令牌/路径错误码稳定 | 满足 |
| 3 | 离线导出：独立 HTML、无 JS 动画 SVG、可嵌入片段；无外部资源；可访问性标题/描述；reduced-motion；测试 | `tests/motion-export.test.mjs` 10/10；产物引用扫描无外链；SVG `role="img"`+`<title>`/`<desc>`+`aria-labelledby`；`prefers-reduced-motion` 规则存在 | 满足 |
| 4 | AI 接口：严格 JSON Schema、系统/工具提示词、≥8 黄金样例、CLI/MCP 适配；样例经真实校验/编译/导出并记录评测 | schema（draft 2020-12）、`SYSTEM_PROMPT`/`TOOL_DESCRIPTION`/两个 builder；16 样例（8 合法/8 非法）；`eval` 16/16；MCP stdio 两种分帧均测；`docs/MOTION-AI.md` | 满足 |
| 5 | 杀手级演示：≥3 场景覆盖三原语 + 1 个 AI 生成→校验→导出故事；产物由真实命令生成、可离线打开；10 秒内传达 | `examples/explanation-layer/` 3 个 spec + `index.html` + 12 个导出产物 + 2 份报告 + AI 修复故事；`build.mjs` 调真实 CLI 生成；画廊每卡一句 caption | 满足 |
| 6 | 文档同步：README 与 ARCHITECTURE 说明新定位、入口、局限；原有文档不丢失 | README 新增 KX-M1 章节、8 个测试文件、目录与交付说明；ARCHITECTURE 增 §8.1、`kinex-motion` CLI、里程碑 KX-M1；16 个相对链接 0 断链 | 满足 |
| 7 | 回归与验收：既有 39 测试通过；`npm test` 全过；既有 `kinex check/build` 与示例站回归；独立验收报告含命令证据 | `npm test` 180/180；`examples/blog` check 6 页无问题、临时副本 build 6 页成功；本报告落盘 | 满足 |
| 8 | 无新增外部依赖；无 commit/push；无越界修改 | `package.json` 与 `package-lock.json` 与备份逐字节一致；仓库无 `.git`；改动限于 M1 文件与已登记共享文档 | 满足 |

## 2. 验证命令与结果

```text
$ npm test
ℹ tests 180
ℹ suites 12
ℹ pass 180
ℹ fail 0
（耗时 20.0 s；8 个测试文件：build 7、explain-motion 24、site-features 8、
  motion-core 96、motion-export 10、motion-cli 14、motion-ai 9、motion-adversarial 12）

$ node --test tests/motion-adversarial.test.mjs tests/motion-core.test.mjs
108 tests / 108 pass / 0 fail

$ node bin/kinex-motion.js eval
"ok": true, "total": 16, "passed": 16, "failed": 0

$ cd /tmp/kx-empty   # 无 site.json，仅有 spec.json
$ node /root/workspace/Kinex/bin/kinex-motion.js validate spec.json
{ "ok": true, "errors": [] }
$ node /root/workspace/Kinex/bin/kinex-motion.js compile spec.json
<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="a" data-kx-to="b" ...>
$ node /root/workspace/Kinex/bin/kinex-motion.js export spec.json --format svg --out out.svg
（out.svg 3533 B）
$ node /root/workspace/Kinex/bin/kinex-motion.js schema >/dev/null
SCHEMA_OK
$ ls site.json
ls: cannot access 'site.json': No such file or directory

$ cd examples/blog && node ../../bin/kinex.js check
Checked 6 pages: no problems found.

$ cp -r examples/blog /tmp/kx-site && cd /tmp/kx-site && node /root/workspace/Kinex/bin/kinex.js build
Built 6 pages into /tmp/kx-site/dist (338ms)

# 演示产物重生成（临时副本，避免污染工作区）
$ node examples/explanation-layer/build.mjs
built 12 artifacts, 2 reports, and 1 gallery in examples/explanation-layer
$ diff -rq examples/explanation-layer /tmp/kx-regen2/examples/explanation-layer
（无输出：逐字节一致；本机重生成约 2.1 s）

# 文档相对链接检查（README、ARCHITECTURE、MOTION-LAYER、MOTION-AI、示例 README）
checked 16 broken 0

# 依赖与版本
$ diff -u /tmp/kinex-m1-backup-b/package.json package.json   # 无差异
$ diff -q /tmp/kinex-m1-backup-b/package-lock.json package-lock.json  # 无差异
$ node bin/kinex.js --version; node bin/kinex-motion.js --version
0.1.1 / 0.1.1
```

## 3. 本轮发现与处置

| 发现 | 等级 | 处置 |
|---|---|---|
| 4 项 `motion-adversarial` 测试红：3 项断言过宽或预期错误（原始 HTML 正则匹配到已转义文本/内联脚本；Markdown 标题被期待出现在 canonical HTML；无意义 `assert.ok(true)`） | 高（阻塞验收） | 已修：用 `node-html-parser` 解析后仅检查元素属性；Markdown 用例改为验证围栏内容转义；删除无效断言；108/108 |
| 空 `figures` 错误码不一致：实现与核心测试为 `E_LIMIT`，独立验收测试期望 `E_REQUIRED` | 中 | 统一为 `E_REQUIRED`（超过 12 仍为 `E_LIMIT`），同步规范、核心测试；记录 D-006 |
| `docs/MOTION-AI.md`、示例 README、审计/复盘缺失；任务板落后 | 中 | 已补齐文档并同步 README/ARCHITECTURE/任务板/任务书勾选 |
| zip 未保留可执行位，`bin/*.js` 与示例 `build.mjs` 不能直接执行 | 低（环境） | 已 `chmod +x`；用 `node` 显式调用作为等价验证 |
| 任务板将“既有 39 测试”作为基线，实际全量为 180 | 低（记录） | README/ARCHITECTURE/任务板统一为 180，并保留“既有测试不回归”的说明 |

## 4. 限制与未覆盖

- **无真实浏览器视觉验收**：环境无浏览器，运行时靠 `happy-dom` 与产物静态检查；未做人眼视觉/动画观感验证。演示画廊可用文件管理器离线打开复查。
- **无 git 基线**：无法用 `git diff` 审计；以 `/tmp/kinex-m1-backup-b/` 备份和文件清单核对替代。
- **无发布**：`schemaVersion` 仍为 1，包版本保持 0.1.1；未执行 npm publish、commit 或 push。
- **产物重生成**：重生成命令会覆盖 `examples/explanation-layer/` 中的已提交产物；本报告验证在临时副本执行且与工作区一致。
- **安全边界**：验收覆盖 XSS/属性注入/恶意输入与协议边界，但不等同于专业安全审计。

## 5. 结论

KX-M1 满足任务书全部验收标准，可以交付用户验收。后续候选（非本轮范围）：真实浏览器/真机视觉回归、npm 发布、git 基线、搜索与图片优化等产品功能。

> **后注（v0.1.4 / v0.1.5 之后）**：本报告列举的产品功能候选中，**RSS/sitemap 已于 v0.1.5 交付**（`site-feeds`：每语言 `feed.xml` 与 `sitemap.xml`，加根级 `robots.txt`）；`kinex serve` 生产缓存、build-report 面板、只回应回环地址的控制台分别由 v0.1.4 交付，控制台的内容编辑、主题/插件切换由 v0.1.5 交付。文中 `6 页` 的示例站现为 18 页，测试数由 180 增至 219。
