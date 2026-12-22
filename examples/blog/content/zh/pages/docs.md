---
title: "用 Kinex 构建"
eyebrow: "文档"
summary: "Kinex v0.1.6 的快速开始、命令、项目结构、主题契约、解释性动效和 AI 接口。"
---

Kinex 把装有 Markdown、一个主题和可选插件的文件夹变成静态 HTML。本页是仓库的简明现场手册，也是全站“开始构建”链接指向的快速开始入口。

## <a id="quickstart"></a>快速开始

在仓库根目录运行这些命令。`npm install` 会获取构建工具的依赖（Node 18 或更高版本）；`npm link` 会把 `kinex` 和 `kinex-motion` 命令放进你的 PATH。

```sh
npm install
npm link
cd examples/blog
kinex check
kinex build
kinex dev
```

`kinex check` 在内存中渲染站点并校验内容契约，不写入 `dist/`。`kinex build` 写出静态站点。`kinex dev` 在 `http://127.0.0.1:3100/` 提供服务，并在源文件变化时重建。用 `kinex dev --port 3101` 选择其他端口。也可以直接通过 `node bin/kinex.js <command>` 调用 CLI。

## <a id="commands"></a>命令

| 命令 | 作用 |
| --- | --- |
| `kinex build` | 从当前站点生成 `dist/`。 |
| `kinex dev` | 构建、本地服务，并在变更时重建。支持 `--port <port>`。 |
| `kinex check` | 在内存中渲染并校验内容契约。不写入任何文件。 |
| `kinex theme list` | 列出已安装主题和内置主题。 |
| `kinex theme add <dir>` | 把本地主题包复制到 `themes/<id>/`，并检查其清单与布局。 |
| `kinex theme use <id>` | 把 `site.json` 切换到已安装或内置主题。 |
| `kinex plugin list` | 列出插件及其契约、来源和启用状态。 |
| `kinex plugin disable <id>` | 在 `site.json` 中禁用一个插件。 |
| `kinex plugin enable <id>` | 在 `site.json` 中重新启用已禁用的插件。 |

`kinex theme add` 复制本地目录；它不会从注册表下载。位于 `themes/<id>/` 的站点安装主题优先于同 id 的内置主题。

## <a id="structure"></a>项目结构

```text
site.json              标题、菜单、启用主题、设置
content/
  pages/               Markdown 页面 → /<slug>/
  posts/               Markdown 文章 → /posts/<slug>/
  zh/
    pages/             中文页面 → /zh/<slug>/
    posts/             中文文章 → /zh/posts/<slug>/
themes/
  signal/              当前站点安装的主题
plugins/               站点本地插件（可选）
public/                复制到站点根目录的文件
dist/                  生成的 HTML、CSS 和资源
```

文章和页面使用 YAML front matter。`title` 在实践中是必需的；`date`、`summary`、`description`、`eyebrow` 和 `tags` 是可选的。每个语言都有一个归档页（`/posts/` 和 `/zh/posts/`），列出该语言的所有文章。构建还会写出 `404.html` 和 `zh/404.html`。

本站通过 `site.json` 中的 `i18n` 配置支持英语与中文。英文使用根路径，中文位于 `/zh/`。默认语言的内容可以直接放在 `content/` 下，也可以放在 `content/<locale>/` 下；其他语言的内容放在 `content/<locale>/posts/` 和 `content/<locale>/pages/` 下。主题界面文案位于 `themes/signal/locales/en.json` 与 `zh.json`。

## <a id="themes"></a>主题

主题是一个文件夹：

```text
themes/signal/
  theme.json           id、名称、版本、设置
  layouts/             base、index、archive、post、page、404
  partials/            可复用的 Liquid 片段
  locales/             主题界面文案（en.json、zh.json）
  tokens.css           主题级设计令牌
  assets/theme.css     布局、菜单与章节栏样式
```

主题必须提供六个必需布局。`theme.json` 声明主题接受哪些设置；只有已声明的设置会传给模板。`site.json` 选择启用的主题。令牌和 CSS 在共享的 `design/default/` 令牌与基础样式表之后加载，`assets/` 下的文件会复制到 `dist/assets/`。

主题可以在 `locales/` 下提供 JSON 字典，例如英文与中文。布局通过 `t` 访问当前语言的文案，缺失时会回退到 `en` 或第一个可用字典。

本站运行位于 `themes/signal/` 的站点安装主题，它不是 Kinex 包内置的。`default` 和 `paper` 内置主题仍可通过 `kinex theme list` 和 `kinex theme use` 使用。

## <a id="motion"></a>解释性动效

动效图是 Markdown 中的原始 HTML。一张图声明一种原语，并为其节点命名：

```html
<figure class="kx-motion kx-motion--cause" data-kx="cause"
        data-kx-from="ttl-zero" data-kx-to="miss-storm">
  <div class="kx-motion-stage"> ... </div>
  <figcaption>一次过期，所有等待者。</figcaption>
</figure>
```

三种原语是 `cause`、`flow` 和 `aggregate`。ID 在页面内必须唯一，每个 `from`、`via`、`to`、`inputs` 和 `target` 引用都必须能解析。`kinex check` 用与运行时相同的规则校验图形。构建只会给包含真实图形的页面注入 `/assets/kinex.js` 和 `/assets/explain-motion.css`。没有图形的页面不会加载运行时。

运行时提供重放控件、静态 HTML 回退内容和 `prefers-reduced-motion` 路径。动画从来不是承载意义的唯一方式。

另一个运行时负责内容之外的那一层界面。`motion-director` 插件把 `/assets/motion-director.js` 和 `/assets/motion-director.css` 注入每一个页面，并把两个文件复制到 `dist/assets/`：

| 挂点 | 作用 |
| --- | --- |
| `data-md-menu` / `data-md-menu-toggle` | 分区菜单：展开、按 Esc 关闭、同步 `aria-expanded`。 |
| 共享元素 | 点击站内链接时，若浏览器支持 `document.startViewTransition`，被点的菜单项会跨越页面变化继续存在；不支持则运行主题的遮罩。 |
| `data-md-particles` | canvas 点阵场，离开视口或标签页隐藏时暂停，`getContext("2d")` 不可用时静默跳过。 |
| `data-md-parallax` | 按滚动位置写入 `--md-progress` / `--md-shift`（仅高档）。 |
| `data-md-magnetic` | 按钮朝指针方向位移（仅高档）。 |
| `data-md-count` | 首次进入视口时数字滚动；HTML 里保留的是最终数字。 |
| `data-md-chapters` | 用 `aria-current` 标出读者当前所在章节。 |
| `data-md-snap` / `data-md-snap-exit` | 让页面启用整屏吸附，并给读者一个看得见的退出口。 |

硬件分档由 `hardwareConcurrency`、`deviceMemory`、`connection.effectiveType` 和 `connection.saveData` 写入 `<html>` 的 `data-md-tier`：`minimal`、`low`、`standard`、`high`。粒子需要 `standard` 或 `high`；滚动视差与磁吸需要 `high`。`prefers-reduced-motion: reduce` 优先于分档，且不注册任何定时器。

Signal 不自带行为脚本：菜单状态、接管切换、章节高亮、滚动揭示和整屏吸附都在上面的引擎运行时里。主题只负责为它们的输出提供样式，仅此而已。它唯一带的那一小段脚本在 `<head>` 里读一个会话标记，避免入场遮罩闪一下。

标上 `data-md-snap` 的分区会把页面变成整屏吸附：一次滚轮手势、`PageDown` 或 `Shift+↓` 正好前进一个整屏，而不是滑过半屏。按 `Esc`、点页内 `#` 锚点、到达首尾、或点那个可见的退出按钮，都会立刻解除；这个选择在当前会话里保留。减弱动效、触屏、低性能档位下不会启用。

独立的动效 CLI 使用 JSON 规约：

| 命令 | 作用 |
| --- | --- |
| `kinex-motion validate [file]` | 按 Schema 与语义规则校验 JSON 动效文档。省略 `file` 则读取 stdin。 |
| `kinex-motion compile [file]` | 把 JSON、Markdown 或动效 HTML 编译为规范 HTML。支持 `--out <path>` 和 `--type <type>`。 |
| `kinex-motion export [file] --format <format>` | 写出离线产物，格式为 `--format html`、`--format svg` 或 `--format embed`。支持 `--out <path>`。 |
| `kinex-motion schema` | 打印 JSON Schema。 |
| `kinex-motion prompt` | 打印系统提示词。 |
| `kinex-motion eval [fixtures-dir]` | 运行黄金样例评估。 |
| `kinex-motion mcp` | 运行 MCP stdio 服务器。 |

`kinex check` 校验页面内图形；`kinex-motion validate` 校验 JSON 文档。两者属于同一套契约。三种原语见[会解释的动效](/zh/motion/)。

## <a id="ai"></a>AI 接口

Kinex Motion 提供 JSON Schema、提示词构建器、16 个黄金样例、带 JSON Pointer 路径的精确错误码，以及包含三个工具的 MCP 服务器：`kinex_motion_validate`、`kinex_motion_compile` 和 `kinex_motion_export`。

支持的循环是 生成 → 校验 → 修复 → 导出。宿主模型生成规约；Kinex 校验它；校验错误作为修复输入返回给模型；修复后的规约可以编译并离线导出。Kinex 不调用模型、不存储 API 密钥，也不管理对话。

完整示例位于 `examples/explanation-layer/`。输出、修复循环与边界见[AI 能校验的动效](/zh/ai/)。

## <a id="limits"></a>边界

Kinex v0.1.6 有意保持范围狭窄：

- 没有数据库、托管后台、账号、评论或服务端渲染。`kinex serve` 运行时的 `/__kinex` 控制台是只回应回环地址的本地构建工具，没有登录、没有客户端脚本，不是托管后台。
- 没有托管主题市场；主题就是本地文件夹。
- Kinex 内部不调用模型。
- 只有三种动效原语，没有任意关键帧、自定义缓动或视频输出。
- 没有客户端应用框架。Kinex 只注入两个运行时（解释性动效、站点界面）；主题可以提供自己的小脚本，而响应式保障属于设计系统，不属于主题。

## <a id="source"></a>源指南

仓库的 `docs/` 目录包含更长的参考资料：`ARCHITECTURE.md`、`THEMES.md`、`MOTION-LAYER.md` 和 `MOTION-AI.md`。本站是同时演练构建、`signal` 主题与动效层的参考示例。
