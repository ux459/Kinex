# 主题开发指南

> **0.1.8 说明**：内置 Liquid 主题（`default`/`paper`、示例站点 `signal`）已移除。当前官方主题是 [`Theme/Website`](../Theme/Website)，一个用 **Astro** 构建的纯静态主题。本文保留对主题契约、设置、Token 与运行时钩子的中文说明，供迁移与自研主题参考；其中 Liquid 模板语法仅适用于旧版引擎。

主题负责布局、局部模板、页面级 CSS 与设计 Token。Kinex 允许站点把本地主题包安装到 `themes/<id>/`。

| Id | 名称 | 说明 |
| --- | --- | --- |
| `default` | Kinex Default | 基于共享设计系统的单栏阅读主题（旧版内置） |
| `paper` | Kinex Paper | 编辑式纸张主题：衬线报头双横线、首字下沉、暖纸 Token 与暗色方案（旧版内置） |

## 0.1.8 官方 Astro 主题

```
Theme/Website/
├─ astro.config.mjs          Astro 配置（output: static，site: kinex.cobo.zh.kg）
├─ public/                   CNAME、favicon.svg 等静态文件
└─ src/
   ├─ components/            KMark.astro（顶栏 K 图标）、SectionGlyph.astro（分段装饰 SVG）
   ├─ data/site.ts           中英双语文案与分节数据
   ├─ layouts/Base.astro     文档骨架、顶栏、导航、分段进度与退出控件
   ├─ pages/                 index.astro（中文）、en/index.astro（英文）
   ├─ runtime/               解释动效与运行时资产
   ├─ scripts/scroll-hijack.ts  增强滚动劫持
   └─ styles/site.css        主题样式与响应式护栏
```

由根脚本 `npm run build:website`（即 `astro build --root Theme/Website --outDir ../../dist/website`）构建，GitHub Actions 在推送 `main` 时自动发布。主题的 K 图标同时用于文档分段装饰（见 `docs/assets/k-section.svg`）。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 解析顺序

当前主题 id 来自 `site.json`（`theme`，默认 `"default"`）。主题 id 必须是小写字母、数字与连字符，且以字母或数字开头。

1. 站点的 `themes/<id>/theme.json` —— 已安装主题优先。
2. Kinex 包内的 `themes/<id>/theme.json` —— 内置主题（0.1.8 已取消）。
3. 否则构建失败：`Theme "<id>" is not installed or built in.`

`kinex theme list` 列出已安装主题及未被覆盖的内置主题，内置项带 `(built-in)`，当前生效主题带 `*`。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 主题包结构

```
themes/<id>/
├─ theme.json       清单与设置声明（必需）
├─ tokens.css       Token 覆盖（可选，推荐）
├─ layouts/         六个必需布局，均为 .html
│  ├─ base.html ├─ index.html ├─ archive.html
│  ├─ post.html  ├─ page.html  └─ 404.html
├─ partials/        可选 Liquid 局部模板，按文件名直接引用
├─ locales/         可选界面词典，如 en.json、zh.json
├─ assets/          递归复制到 dist/assets/
└─ preview.png      可选预览图（不参与构建）
```

`theme add` 检查 `theme.json`、校验清单并确认六个必需布局存在，不下载远程包。

界面文案可放在 `locales/<code>.json`。加载器优先匹配当前 locale 代码或语言标签，其次回退到 `en`，再回退到首个词典；模板中以 `t` 访问，缺失键渲染为空。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## `theme.json`

```json
{
  "id": "paper",
  "name": "Kinex Paper",
  "version": "0.1.0",
  "description": "An editorial paper theme with serif typography and a warm reading surface.",
  "engine": "^0.1.0",
  "settings": {
    "logoText": { "type": "text", "default": "Kinex Paper" },
    "tagline": { "type": "text", "default": "Notes on systems, caches, and the web." },
    "accent": { "type": "color", "default": "#1F4E8C" },
    "accentDark": { "type": "color", "default": "#8FB4E3" }
  }
}
```

校验规则：

- `id` —— 必需，小写字母数字与连字符，必须与目录名一致。
- `name` —— 必需，非空字符串。
- `version` —— 必需，非空字符串。
- `description` —— 可选元数据。
- `engine` —— 可选的 semver 范围，声明主题支持的引擎版本。加载器与当前引擎比对，不匹配时报错并同时给出两个版本。支持 `0.1.6`、`^0.1.6`、`~0.1.6`、`>=0.1.0`、`>=0.1.0 <0.3.0`、`*`。
- `settings` —— 可选对象，每项为 `{ "type", "default", … }`。`type` 可以是 `text`、`color`、`number`、`boolean`、`url`；省略 `type` 视作 `text`。可选边界：文本 `maxLength`，数字 `min`/`max`。默认值在加载时校验，主题不能自带违反自身声明的默认值。

设置合并：

1. 每个声明项取其默认值。
2. `site.json` 的 `settings` 覆盖已声明键，并按声明类型校验。
3. `site.json` 中未声明的键被忽略并给出警告。
4. 合并结果以 `settings`（以及 `site.settings`）暴露给模板。
5. 每次构建重新解析设置，因此修改 `site.json`（手改或管理界面）无需重启即可在下次构建生效。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 模板与布局

模板使用 LiquidJS，支持 `{{ expression }}`、`{% for %}`、`{% if %}`、`{% include "partial.html" %}` 及 Liquid 过滤器；局部模板位于 `partials/`，按文件名引用。

对每个页面，Kinex 先渲染所需布局（`index`、`archive`、`post`、`page`、`404`），再用 `layouts/base.html` 包裹，布局输出以 `content` 提供：

```liquid
<!-- layouts/base.html -->
<!doctype html>
<html lang="{{ site.language }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ page.title }} · {{ site.title }}</title>
  <link rel="stylesheet" href="/design/tokens.css">
  <link rel="stylesheet" href="/design/base.css">
  {% if theme.tokensUrl %}
  <link rel="stylesheet" href="{{ theme.tokensUrl }}">
  {% endif %}
  <link rel="stylesheet" href="/assets/theme.css">
</head>
<body class="theme-paper">
  {% include "header.html" %}
  <main id="main">{{ content }}</main>
  {% include "footer.html" %}
</body>
</html>
```

布局文件接收：

```js
{
  site: { title, description, language, url, menu, settings, year, locale },
  theme: { id, name, version, description, dir, manifest, settings, tokens, tokensUrl },
  settings: { /* 主题默认 + site.json 覆盖 */ },
  locale: { code, label, lang, prefix, isDefault },
  locales: [ { code, label, lang, prefix, isDefault } ],
  t: { /* 当前 locale 的主题词典 */ },
  page: {
    title, date, content, url, tags, summary,
    slug, description, kind, eyebrow, layout,
    isHome, locale, alternates, headings
  },
  posts: [ { slug, title, url, date, summary, tags, kind } ],
  tokens: { /* 解析后的 token 名 -> 值 */ },
  helpers: { url(path), asset(path) }
}
```

`page.kind` 区分 `home`、`archive`、`post`、`page`、`404`；`page.layout` 为当前布局名。首页与归档布局还会收到已发布文章列表。`base.html` 中的 `content` 即渲染后的布局 HTML。

`page.alternates` 为每个已配置 locale 列出 `{ code, label, lang, prefix, url, isDefault, current }`，用于语言切换与 `hreflang`。当前页若无译文，则指向该 locale 的首页。

`page.headings` 按文档顺序列出内核在渲染文章中识别出的分节标题，格式为 `{ level, id, text }`，覆盖 `h2` 与 `h3`；无 `id` 的标题生成 slug（重复项追加 `-2`、`-3` …），已有的 `<a id="…"></a>` 锚点会被复用而不重复生成。可用于目录侧栏：

```liquid
{% if page.headings.size > 0 %}
<ol class="chapter-rail" data-md-chapters>
  {% for heading in page.headings %}
  <li class="chapter-item" data-level="{{ heading.level }}">
    <a href="#{{ heading.id }}">{{ heading.text }}</a>
  </li>
  {% endfor %}
</ol>
{% endif %}
```

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 菜单

`site.menu` 已完成本地化并按当前 locale 调整前缀。每项带 `label`、`url` 以及内核补充的 `index`（位置）和 `current`（是否匹配当前页）。同一 `group` 下的条目共享 `groupLabel`。`site.json` 声明的所有字段在归一化后都会保留：

| 字段 | 类型 | 用途 |
| --- | --- | --- |
| `label` / `labels` | 字符串 / 对象 | 菜单文字，或按 locale 映射 |
| `url` | 字符串 | 目标地址（按 locale 调整前缀） |
| `description` / `descriptions` | 字符串 / 对象 | 标签下的一行说明 |
| `icon` | 字符串 | 主题映射为 SVG 的标记（不是 URL） |
| `group` / `groups` | 字符串 / 对象 | 相邻条目共享的分节标题 |
| `children` | 数组 | 一层子条目，字段同上 |

分节标题自动共享：在分节首项声明 `groups`，其余相同 `group` 的条目继承它。当前页 URL *位于*某条目 URL 之下时，该条目还会带 `trail` 标记，方便同时标出精确命中和所属分节。

不要依赖 `theme.tokens` 处理随 `prefers-color-scheme: dark` 变化的值；解析后的 Token 映射只是便利，主题感知样式应使用 `tokens.css` 中的 CSS 自定义属性。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## Token 与深色模式

设计 Token 按以下顺序叠加：

1. 共享设计系统的 `/design/tokens.css`。
2. 当前主题的 `tokens.css`，复制为 `/assets/theme-tokens.css`。
3. 主题 `assets/` 中的 `/assets/theme.css`。

主题 Token 在设计 Token 之后加载，因此主题可在 `:root` 中覆盖任意设计 Token。它也**必须在 `@media (prefers-color-scheme: dark)` 内自行声明深色值**，否则未重声明的 Token 会沿用 `/design/tokens.css` 的暗色值。

示例 `tokens.css`：

```css
:root {
  --paper: #f6f1e6;
  --paper-2: #efe7d8;
  --card: #fffdf8;
  --ink: #221f1a;
  --muted: #6a6257;
  --line: #d9cebb;
  --accent: #1f4e8c;
  --signal: #1f4e8c;
  --font-sans: "Iowan Old Style", Palatino, Georgia, serif;
  --measure: 43rem;
}

@media (prefers-color-scheme: dark) {
  :root {
    --paper: #141310;
    --paper-2: #1c1a16;
    --card: #1f1c17;
    --ink: #ece5d6;
    --muted: #a79c89;
    --line: #3a342b;
    --accent: #8fb4e3;
    --signal: #8fb4e3;
  }
}
```

若存在 `tokens.css`，`theme.tokensUrl` 为 `/assets/theme-tokens.css`；否则为 `null`，且不复制 Token 样式表。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 站点级配色与内联覆盖

主题通常暴露 `accent` 与 `accentDark` 设置，站点可在 `site.json` 覆盖：

```json
{
  "settings": {
    "accent": "#FF3B1F",
    "accentDark": "#FF8A70"
  }
}
```

要让两种模式都采用站点覆盖值，可在 `base.html` 中由合并后的设置写入 CSS 自定义属性：

```liquid
<style>
  :root { --accent: {{ settings.accent }}; --signal: {{ settings.accent }}; }
  @media (prefers-color-scheme: dark) {
    :root { --accent: {{ settings.accentDark }}; --signal: {{ settings.accentDark }}; }
  }
</style>
```

放在样式表链接之后，即可同时覆盖设计 Token 与主题的 `tokens.css`。若用户提供的值不可信，应做转义或校验；主题设置视同站点配置。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 资产与样式

- `themes/<id>/assets/` 下任意文件递归复制到 `dist/assets/`，主题样式表通常是 `assets/theme.css`，以 `/assets/theme.css` 引入。
- 主题 `assets/` 下的额外脚本可随 `base.html` 加载。官方站点的 Signal 主题不附带行为脚本：菜单状态、页面过渡、章节高亮、滚动揭示与分段栈都属于引擎运行时，避免主题重复绑定同一控件。Signal 唯一内联在 `<head>` 的几行代码，是为首屏绘制前同步读取 `kinex:transition` 会话标记并设置 `html.is-entering`；决定首屏绘制的标记必须同步读取，因此不能移入延迟加载的运行时。
- 引擎（而非主题）注入两个运行时：`explain-motion`（仅含真实图表的页面）与 `motion-director`（所有页面，因为分节菜单与页面过渡属于站点框架）。主题可以为它们的输出写样式，但不得依赖它们：关闭 JS 时，菜单就是普通 `<nav>` 链接，章节目录就是普通 `<ol>`。
- 通过标记对接运行时，而不是复制逻辑：`data-md-menu` / `data-md-menu-toggle` 用于菜单，`data-md-particles` 用于画布，`data-md-parallax` 与 `data-md-magnetic` 用于可选纵深，`data-md-count` 用于数字。运行时在 `<html>` 写入 `data-md-tier`（`minimal` / `low` / `standard` / `high`），主题可在只面向高能力硬件的效果中以此作为 CSS 钩子。
- 共享元素过渡靠名字而非脚本：在需要跨页移动的元素上写 `data-md-shared-name="<唯一名>"`。运行时在支持 `document.startViewTransition` 时接管导航，否则回退到主题自带的幕布。
- **滚动劫持按页选择启用。** 在每个全屏分节上写 `data-md-snap`（一页至少两节），运行时每次手势只推进一节——滚轮、`PageDown`、`Shift+↑/↓`——不让一次轻滑飘过半节。在 `prefers-reduced-motion`、触屏以及 `minimal`/`low` 档位自动关闭；并总是在 `Escape`、页内 `#` 链接、到达首尾分节以及可见退出控件时释放。主题侧承担三件事：把定高钳制交给 CSS（Signal 的 `html.md-snap` 让每块 `min-height: 100dvh`，高于视口的面板退出分段）、为 `html.md-snap` 状态写样式并让该类成为唯一开关、提供标有 `data-md-snap-exit` 的退出按钮（Signal 在 `data-md-snap-progress` 显示进度）。需要保留原生滚动的内容——菜单、代码块、表格、自定义滚动区——要么是 `pre`/`table`/`.site-menu`，要么加 `data-md-snap-free`。
- **响应式护栏不可覆盖。** `design/default/base.css` 末尾有一段规则，阻止顶栏项被压缩到小于内容、阻止页面横向滚动（`body { overflow-x: clip }` 而非 `hidden`，以保住 sticky 顶栏），并在 `(pointer: coarse)` 下保持触控目标 2.75rem。主题样式只能追加不能移除，除非替换 `design` 插件。
- CSS 保持自包含：不引用外部字体、CDN 链接或远程图片；使用系统字体栈与内联或复制的资产。
- 尽量基于共享设计 Token 写选择器，让深色模式与未来主题保持一致。
- 支持 `@media (prefers-reduced-motion: reduce)`；Kinex 的设计规则要求动效收拢且控件仍可用。
- 保持焦点样式可见、点击区域可用。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 设计主题

- `base.html` 定义文档骨架、样式表顺序与跳转链接；把 `{{ content }}` 放在 `<main>` 内。
- 各布局渲染对应页面类型。官方主题常见模式：首页 hero + 文章卡、归档列表、带 `.prose` 的文章、普通页面、带返回首页链接的 404。
- 用局部模板复用页头、页脚与卡片。
- 长文内容共享设计系统基础样式（`.prose`），在 `assets/theme.css` 叠加主题专属排版。
- 在 body 或容器上加 `class`（如 `theme-paper`），让页面样式有作用域且易调试。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 测试主题

1. 建立包含 `theme.json`、六个布局以及（如使用）`tokens.css`、局部模板、`assets/` 的目录。
2. 放到站点的 `themes/<id>/`，或用 `kinex theme add` 指向它。
3. 执行 `kinex theme use <id>`。
4. 执行 `kinex check` 与 `kinex build`。
5. 检查构建产物：HTML 结构、`/assets/theme.css` 与 `/assets/theme-tokens.css` 链接、Token 值、焦点与减弱动效样式、无文章的页面（404）。
6. 切换 `site.json` 设置，确认覆盖与深色方案行为。
7. 检查设计系统守护的宽度：340px、420px、760px 及桌面。顶栏不得重叠或把页面顶向侧边，触控视口下每个控件高度至少 44px。
8. 若使用 `data-md-snap`，在页面中段刷新、按 `Escape`、点击页内锚点、Tab 到退出控件——每一种都必须立即恢复正常滚动，且选择在同一会话的切页后保持。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 限制

- 没有远程主题注册表或市场；`theme add` 只复制本地目录。
- `theme add` 不覆盖已有安装；重装本地包前需先删除目录。
- 主题不能定义新的插件契约，也不能运行构建期 JavaScript；构建特性应写成 `plugins/<id>/` 下的站点插件。类型化设置与 `engine` 范围就是全部配置面。
