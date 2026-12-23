# Kinex 架构与范围（v0.8 / 基于 v0.4 决策记录）

> 状态：v0.1.6 已实现 M0–M4、M5 引擎服务与内容工作台、响应式护栏与滚动劫持，以及 2026-12-20 交付的 KX-M1 独立解释动效层。**0.1.8 起 Astro 只负责构建官方 Astro 官网，不再是内核的强制构建器**：`kinex build/dev/serve/check/theme/plugin` 恢复为站点内核命令；官网 `Theme/Website` 由 Astro 构建并已多页化、接入解释动效运行时。旧内置主题、示例博客与旧目录（`src/`、`themes/`、`design/`、`examples/`）仍不随包发布；根目录仅保留 `bin/`、`CLI/`、`Theme/`、`docs/`、`tests/`。
> 英文原件见 `docs/ARCHITECTURE.md`；本文为简体中文对照版。

## 0. 决策记录

| 主题 | 决定 |
| --- | --- |
| 产品形态 | 静态优先站点生成器：内容是文件，产物是纯静态 HTML，无数据库 |
| 主题系统 | 站点模式：Liquid 主题（`themes/<id>/theme.json` + `layouts/`）；官网 `Theme/Website` 为唯一官方主题，使用真实 Astro；旧版内置主题已退役 |
| 模板语言 | 站点模式保留 Liquid（`{{ }}` / `{% for %}` / `{% if %}` / `{% include %}`）；官网使用 Astro 组件 |
| 生成器依赖 | 允许成熟的构建期依赖以缩短开发时间；生成产物保持零运行时依赖（滚动叙事为渐进增强） |
| Markdown | 完整 GFM |
| 插件系统 | 一切皆插件，拆分为原子集合；0.1.8 增加插件 SDK |
| CLI | 全局安装（`npm i -g kinex`，命令 `kinex`） |
| 打包 | 一个完整 npm 包安装全部官方能力；内部每个能力都是同一插件契约下的原子插件 |
| 包名 | npm 上可用即使用 `kinex`；否则使用作用域包（如 `@kinex/cli`） |
| 旧版种子演示 | 0.1.8 已随旧目录移除 |
| 示例文章 | *The Cache Stampede* 原在示例站点，0.1.8 移除 Blog 后不再随包发布 |
| 首个里程碑 | 文档先行，再写代码 |
| 0.1.8 新增 | 内核与 Astro 官网解耦、官网多页化并接入解释动效、完整滚动劫持、DSL、更强引擎、P2P、PHP 选择性依赖、插件 SDK |

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 1. 定位

**Kinex 是静态优先的站点生成器，拥有自己的新主题、新 UI 与设计系统，能力定位为更强的 WordPress 级工具。**

| | WordPress | Kinex |
| --- | --- | --- |
| 运行时 | PHP + MySQL | Node/Astro 生成站点；产物为纯静态文件 |
| 内容 | 数据库 | 文件（Markdown + front matter，或 Astro 数据） |
| 管理 | 在线后台 | 编辑文件 + 本地预览 |
| 主题 | PHP 主题 | `Theme/` 下的 Astro 主题（0.1.8）；旧版为可安装主题包 |
| 设计 | 每个主题自行其是 | 共享设计系统（Token + 组件 + K 标识） |
| 功能组织 | 核心 + 钩子 + 插件 | **一切皆插件**：极薄内核，其余皆为原子插件 |
| 解释动效 | 外部插件 | 内置设计系统插件（三原语 + 契约校验） |
| 分发 | 单一服务器 | 静态托管 + GitHub Actions + P2P（0.1.8） |

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 2. 架构总览：微内核 + 原子插件

**内核只做四件事：**

1. 站点加载（定位 `site.json`、读取配置、校验）
2. 插件注册表（发现插件、校验清单、依赖排序、加载与生命周期）
3. 管线与钩子分发（运行阶段、分发契约贡献）
4. 日志与诊断（错误可追踪，绝不吞掉）

**其余一切都是插件**：内容源、front matter、Markdown/GFM、模板引擎、主题、资产处理、本地服务器、`build` / `dev` / `theme` / `plugin` / `check` 命令、设计 Token、解释动效。每一个都是可独立启用、禁用或替换的原子插件。

### 原子集原则

- 一个插件 = **一项原子能力**（单一职责、显式契约）
- 复合体验由原子插件组合而成，没有隐藏逻辑
- 官方预设是原子插件的清单（可选、可禁用、可覆盖）
- 替换任一原子不得破坏其他原子：只依赖契约接口，绝不依赖插件内部实现
- 粒度下限：仅当某能力可独立替换且拆分有意义时才拆（绝不为每条 CSS 属性建一个插件）

```
                   ┌──────────────────────────────┐
                   │         kinex kernel          │
                   │ site load · registry · hooks  │
                   └──────────────┬───────────────┘
                                  │  dispatch
          ┌───────────────────────┼───────────────────────┐
          ▼                       ▼                       ▼
    content-*                template-*                command-*
    (markdown, yaml)         (astro / liquid)           (build, dev, check)
          │                       │                       │
          └───────────────────────┼───────────────────────┘
                                  ▼
                        contract registry
                        (provide / require)
```

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 3. 内核（CLI/kernel.js）

职责边界：

- `createKernel({ cwd, config, ... })` —— 纯构造，不执行副作用
- `discoverPlugins()` —— 扫描内置插件目录与站点 `plugins/`，校验清单、按 `dependsOn` 拓扑排序
- `load()` —— 按序调用 `apply(ctx)`，收集 `ctx.provide` 与 `ctx.hooks.on`
- `dispatch(name, payload)` —— 按序运行钩子，汇总返回值，失败时保留栈信息
- `runCli(argv)` —— 命令分发；命令本身也是插件（`command-*`）

插件清单（站点 `plugins/<id>/plugin.json` 或内置导出对象）至少声明 `id`、`name`、`contract`、`dependsOn`。契约驱动：插件通过 `ctx.provide(contract, value)` 提供能力，通过 `ctx.require(contract)` 获取能力；不满足依赖时报错而非静默降级。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 4. 内容与构建管线

构建阶段（钩子顺序）：

1. `content:collect` —— 扫描内容文件，解析 front matter，生成内容模型
2. `content:transform` —— Markdown/GFM → HTML，提取标题
3. `template:render` —— 用布局与局部模板渲染页面
4. `build:beforeWrite` —— 注入仅在含特定标记时需要的资产（如解释动效）
5. `build:write` —— 写出 `dist/`
6. `build:afterWrite` —— 复制公共资产、生成报告

0.1.8 有两条独立的构建路径：

```sh
kinex build               # 在 site.json 站点内：内核 + Liquid 主题 + 原子插件
kinex website build       # 官方 Astro 官网（= npm run build:website）
npm run build:website     # astro build --root Theme/Website --outDir ../../dist/website
```

`kinex` 会从当前目录向上寻找 `site.json`：找到则把 `build`、`dev`、`serve`、`check`、`theme`、`plugin` 交给内核插件；找不到则报错并提示使用 `kinex website build` / `kinex website dev`，不再隐式构建官网。解释动效、Skill、MCP 与 DSL 始终由 Kinex 自身的 `CLI/` 处理；`kinex-motion` 不依赖站点或官网。`explain-motion`、`motion-director`、`build-report` 注入插件已将运行时目录修正为 `Theme/Website/src/runtime`。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 5. 站点配置（site.json）

字段：`title`、`description`、`language`、`url`、`theme`、`menu`、`settings`、`locales`、`plugins`。多语言通过 `locales` 与 `prefix` 生成路径；`menu` 归一化后附加 `index`、`current`、`trail`、`groupLabel`。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 6. 主题系统

### 6.1 0.1.8 官方主题结构

```
Theme/Website/
├─ astro.config.mjs
├─ public/                 CNAME、favicon.svg
└─ src/
   ├─ components/          KMark.astro、SectionGlyph.astro
   ├─ data/site.ts         中英双语分节文案
   ├─ layouts/Base.astro   顶栏、导航、分段进度、退出控件
   ├─ pages/               index.astro、en/index.astro
   ├─ runtime/             kinex.js、explain-motion.css、motion-director.js 等
   ├─ scripts/             scroll-hijack.ts（增强滚动劫持）
   └─ styles/site.css      设计系统、响应式护栏
```

旧版主题包结构（`themes/<id>/`：`theme.json`、`tokens.css`、`layouts/`、`partials/`、`assets/`、`preview.png`）与 Liquid 模板语法见 `docs/THEMES.md`，仅作历史参考。

### 6.2 主题清单

`theme.json` 曾包含 `id`、`name`、`version`、`engine`（semver 范围，由 `engineSatisfies()` 校验）、`description`、`settings`（`text` / `color` / `number` / `boolean` / `url` 类型与默认值校验）。0.1.8 的 Astro 主题由 `astro.config.mjs` 与 `package.json` 声明。

### 6.3 主题 API（旧版渲染上下文）

旧版模板接收显式上下文，不接触文件系统：`site`、`theme`、`settings`、`locale`、`locales`、`t`、`page`、`posts`、`tokens`、`helpers`。0.1.8 由 Astro 的 `Astro.props`、`Astro.locals` 与组件 props 取代。

### 6.4 安装与切换（旧版）

`kinex theme list` / `add <目录>` / `use <id>`；安装校验结构与 `engine` 范围，不覆盖已有安装，不含远程市场。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 7. 设计系统

四层，既作为文档也作为可执行文件维护：

1. **Token**：纸/墨/弱化文字/线、信号色、系统字体栈、字号阶、行高、间距、圆角、边框、阴影、动效时长。
2. **基础层**：重置、排版、`.prose`、表单、焦点样式、无障碍、响应式护栏。
3. **组件层**：顶栏 K 标识、卡片、菜单、按钮、分段装饰 SVG（`SectionGlyph`）、进度/退出控件。
4. **主题层**：`Theme/Website/src/styles/site.css` 组合以上各层并给出暗色方案。

响应式护栏：`body { overflow-x: clip }` 而非 `hidden`，以免破坏 sticky 顶栏；顶栏子项不被压缩到小于内容；`(pointer: coarse)` 下触控目标至少 2.75rem。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 8. 解释动效层

三原语：`cause`、`flow`、`aggregate`。运行时为 `Theme/Website/src/runtime/kinex.js` 与 `explain-motion.css`；校验与编译器在 `CLI/motion/`。详见 `docs/EXPLAIN-MOTION.md` / `.zh.md`、`docs/MOTION-LAYER.md` / `.zh.md`、`docs/MOTION-AI.md` / `.zh.md` 与 `docs/research/explanation-layer.md` / `.zh.md`。

无障碍基线：可见 `<figcaption>` 用文字陈述论断；覆盖层 `aria-hidden`；`prefers-reduced-motion` 下静态完成；无 JS 节点与说明仍可读；不插入重播按钮。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 9. 完整滚动劫持（0.1.8 强化）

见 `Theme/Website/src/scripts/scroll-hijack.ts`：

- 一次手势推进一个 `data-kx-section`；滚轮累积阈值、760ms 锁、`PageDown`/`PageUp`、方向键、`Home`/`End`、数字 1–9 直达、触屏滑动。
- 四条退出路径：`Escape`、可见退出控件、页内 `#` 锚点、到达首尾自然放行；选择记入 `sessionStorage`（`kinex:snap-off`），同一会话切页保持。
- 嵌套滚动豁免：`[data-kx-snap-free]`、`[data-kx-scroll]`、`pre`、`table`、`textarea`、`select`。
- `prefers-reduced-motion`、段落少于 2 或用户已退出时不注册监听；`scroll` 回调同步侧栏进度。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 10. 插件系统与 SDK（0.1.8）

- 插件由 `CLI/kernel.js` 发现、按 `dependsOn` 拓扑排序、以 `apply(ctx)` 注入；契约通过 `provide`/`require` 连接。
- 插件 SDK 提供公开 API：清单校验、契约声明、钩子类型、DSL 扩展点、诊断与错误码；第三方插件不得依赖内核内部文件。
- 动效/Skill/MCP 能力由 Kinex 引擎自身处理：`CLI/motion/` 提供 JSON Schema、提示词、评测器与 MCP stdio 服务。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 11. DSL、P2P 与 PHP 选择性依赖（0.1.8）

- **DSL**：声明式描述分节、动效、内容与数据来源；与 JSON Schema 及语义校验共用稳定错误码。
- **P2P**：节点间直接同步与分发静态产物，不依赖中心服务。
- **PHP 选择性依赖**：仅在需要动态网关时启用，默认零服务端依赖。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 12. 分发与 CI

`ux459/Kinex` 是唯一仓库，内置 `.github/workflows/deploy.yml`：push `main` → `npm ci` → `npm run build:website` → `actions/upload-pages-artifact` → `actions/deploy-pages`。Pages 自定义域 `kinex.cobo.zh.kg`（DNS CNAME → `ux459.github.io`，TLS 证书已批准）。`Theme/Website/public/CNAME` 随产物发布。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 13. 范围之外

- 远程主题市场 / 插件市场
- 搜索、图片处理、自动语言协商、机器翻译
- 旧版种子演示的独立 CLI 或协议文件
- 其他三种动效原语（branch / cycle / hierarchy）
- 视频/MP4 输出与任意关键帧/缓动

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 14. 开放项

无阻塞项。实现期核验记录（2026-12-20）：

1. `kinex` 在 npm registry 上可用，包使用此名称。
2. 依赖版本与 API 已核验；0.1.8 的 `astro` 仅作为官网构建依赖，站点模式使用内核与 Liquid。
3. 旧版 219 项测试随旧目录一并退役；当前 18 项测试覆盖目录结构、站点内核构建与动效注入、独立 `kinex-motion` 校验、官网多页双语输出、运行时/样式加载、真实 `data-kx` 图与增强滚动劫持。
