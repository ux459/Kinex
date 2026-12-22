# 解释性动效

Kinex 为内容中的图表提供一套小巧、自包含的解释性动效层，由四部分组成：

- `CLI/plugins/explain-motion.js` —— 构建管线到浏览器资产的桥接插件。
- `Theme/Website/src/runtime/kinex.js` —— 零依赖浏览器脚本，提供 `cause`、`flow`、`aggregate` 三种原语。
- `Theme/Website/src/runtime/explain-motion.css` —— 图表、节点与覆盖层的布局与动画样式。
- `CLI/plugins/check-explain-motion.js` —— 构建/`check` 期校验，与运行时共用同一套规则。

没有 JavaScript 框架，不向站点发布 npm 包，除浏览器原生 API 外没有运行时依赖。

## 资产如何投递

`explain-motion` 提供 `explain-motion` 契约：

```js
{
  scriptUrl: "/assets/kinex.js",
  stylesheetUrl: "/assets/explain-motion.css",
  primitives: ["cause", "flow", "aggregate"],
  defaultDuration: 1100,
  minDuration: 100,
  maxDuration: 10000
}
```

构建期间：

1. `build:beforeWrite` 检查每个渲染后的页面。若页面含真实带 `data-kx` 属性的标签，则插入：

   ```html
   <link rel="stylesheet" href="/assets/explain-motion.css">
   <script src="/assets/kinex.js" defer></script>
   ```

   样式表插在 `</head>` 前，脚本插在 `</body>` 前。没有动效标记的页面完全不改。
2. `build:afterWrite` 中，若有页面使用动效，则把 `Theme/Website/src/runtime/kinex.js` 与 `explain-motion.css` 复制到 `dist/assets/kinex.js` 与 `dist/assets/explain-motion.css`。

检测在渲染后的 HTML 中寻找形如 `<... data-kx...>` 的标签，因此代码块中被转义的示例（如 `&lt;figure data-kx="cause"&gt;`）会被忽略。标签判定要求 `data-kx` 后紧跟空白、`=`、`>` 或 `/`，所以单独的 `data-kx-state` 之类属性不会触发资产加载。

若在 `site.json` 中禁用 `explain-motion`，注入与复制都不执行，图表标记仍作为普通 HTML 留在产物里。运行时资产从站点根路径（`/assets/...`）寻址，当前不支持部署在子路径下的站点。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 标记契约

动效图表就是普通 HTML 容器。容器声明原语，并通过 `id` 引用后代元素。最简单的 `cause` 示例：

```html
<figure class="kx-motion kx-motion--cause"
        data-kx="cause"
        data-kx-from="kx-expire"
        data-kx-to="kx-miss"
        data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="kx-expire">
      <span class="kx-node-title">One hot key expires</span>
      <span class="kx-node-note">The cached value is gone</span>
    </div>
    <div class="kx-node kx-node--target" id="kx-miss">
      <span class="kx-node-title">100,000 misses</span>
      <span class="kx-node-note">All racing to the database</span>
    </div>
  </div>
  <figcaption class="kx-caption">
    Cause: a single expiry releases a burst of concurrent reads.
  </figcaption>
</figure>
```

Markdown 内容中，原始 HTML 块前后应留空行，以便 Markdown 解析器整块透传。

### 属性

| 属性 | 必需 | 适用原语 | 含义 |
| --- | --- | --- | --- |
| `data-kx` | 是 | 容器 | 原语名：`cause`、`flow`、`aggregate` |
| `data-kx-from` | 是 | `cause`、`flow` | 来源元素 id（单个） |
| `data-kx-to` | 是 | `cause`、`flow` | 目标元素 id（单个） |
| `data-kx-via` | 否 | `flow` | 一个或多个途经 id；不得重复，也不得包含 from/to |
| `data-kx-inputs` | 是 | `aggregate` | 两个或更多输入 id |
| `data-kx-target` | 是 | `aggregate` | 结果元素 id（单个）；不得是输入之一 |
| `data-kx-duration` | 否 | 全部 | 动画时长（毫秒），100–10000；默认 1100 |

列表属性（`data-kx-via`、`data-kx-inputs`）接受逗号、空格或两者混合分隔的 id；单值属性必须恰好包含一个 id。

运行时还拥有容器上的这些控制/状态属性：

| 属性 | 写入方 | 含义 |
| --- | --- | --- |
| `data-kx-state` | 运行时 | `idle`、`playing`、`done` 或 `invalid` |
| `data-kx-runs` | 运行时 | 播放已启动的次数 |
| `data-kx-invalid` | 运行时 | 首个校验错误，仅在无效图表上出现 |

容器上任何其他以 `data-kx-` 开头的属性都会报「未知属性」。

### id 与作用域

- 引用 id 只在同一个图表容器内解析。
- 每个被引用的 id 必须存在且在该图表中唯一；即使只用到第一个，重复 id 也会被报告。
- 嵌套 `[data-kx]` 容器内的元素不算外层图表的引用。
- **不支持嵌套动效容器。** 含另一个 `[data-kx]` 后代的图表无效，报错：
  `Nested [data-kx] containers are not supported; use one primitive per figure.`
- 建议使用 `kx-` 之类的前缀，保证全页 id 唯一，尽管运行时已按图表限定作用域。

### 原语语义

- **`cause`** —— 从一个元素到另一个元素。绘制连接轨道，从源向目标发送火花，并在目标处脉冲一圈。
- **`flow`** —— 经由可选 `via` 途经点的路线。绘制 from → via… → to 的折线，彗星沿路径行进并在终点结束。
- **`aggregate`** —— 多路输入汇聚到目标。每条输入各绘一条轨道，火花各自抵达目标并触发目标脉冲。

`Theme/Website/src/runtime/explain-motion.css` 使用的默认样式类为 `kx-motion`、`kx-motion-stage`、`kx-node`、`kx-node--source`、`kx-node--target`、`kx-node-title`、`kx-node-note`、`kx-caption`；这些只是约定，不是校验要求；布局几何取自真实渲染盒。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 运行时行为

### 初始化与自动播放

`kinex.js` 在页面解析完成后执行（`defer`）。加载时调用 `init(document)`；若文档仍在加载则等待 `DOMContentLoaded`。`init(root)` 幂等：容器记录于内部 `WeakSet`，最多处理一次。

对每个顶层 `[data-kx]` 容器：

1. 用 `inspect(container)` 校验。
2. 无效则标记 `data-kx-state="invalid"` 与 `data-kx-invalid="<首个原因>"`，不播放也不抛错。
3. 有效则设 `data-kx-state="idle"` 与 `data-kx-runs="0"`。不会向图表中插入按钮或其他控件。
4. 在 `prefers-reduced-motion: reduce` 下立即调用 `play(container)`，绘制静态覆盖层并以 `done` 结束。
5. 否则用阈值为 `0.3` 的 `IntersectionObserver` 观察图表。首次相交时停止观察并开始播放；已在视口内的图表在观察器回报后立即播放。
6. 若没有可用的 `IntersectionObserver`，或 `observe()` 抛错，则立即开始播放。

图表处理后，迟到或重复的观察器回调会被忽略。

### 播放状态

| 状态 | 含义 |
| --- | --- |
| `idle` | 有效、已初始化，等待滚动进入视口 |
| `playing` | 覆盖层动画正在运行 |
| `done` | 覆盖层已完成（或作为兜底立即完成） |
| `invalid` | 标记校验失败，不运行动画 |

每次被接受的 `play` 调用都会递增 `data-kx-runs`。动画运行中再次调用 `play` 会取消上一次并重新开始。

运行期间，`play` 在图表中创建绝对定位的 SVG 覆盖层 `.kx-stage`。该覆盖层带 `aria-hidden="true"`、`focusable="false"` 与 `pointer-events: none`，不拦截点击、链接或文本选择。再次调用 `play` 会先清除旧覆盖层再绘制新的，最多只保留一个播放覆盖层。

### 优雅降级

| 条件 | 行为 |
| --- | --- |
| `prefers-reduced-motion: reduce` | 绘制静态覆盖层，状态变为 `done`；再次 `play` 重复静态完成态。 |
| 几何为零/无效（隐藏、未布局，或零长度路径） | 不创建覆盖层，状态直接变为 `done`；不抛异常。 |
| 覆盖层 SVG 无 `Element.animate` | 动画器回报无动画，覆盖层替换为静态帧，状态变为 `done`。 |
| 无 `IntersectionObserver` / `observe()` 抛错 | 立即开始播放。 |
| `flow` 缺少 `requestAnimationFrame` 或 `SVGPathElement.getPointAtLength` | 彗星标记改用 Web Animations API 在终点处动画，而非沿路径行进。 |
| `flow` 缺少 `getTotalLength` | 线条不做 stroke-dash 偏移动画；彗星仍行进或在终点淡出。 |
| 标记无效 | `data-kx-state="invalid"`，设置 `data-kx-invalid` 原因，无覆盖层、不抛错。 |
| 禁用 JS 或运行时缺失 | 图表仍是可读 HTML 及其说明文字。 |

播放在配置时长加一小段收尾超时后结束，并把容器标为 `done`。`play` 对无效或不可用输入返回 `false`，成功启动有效播放返回 `true`。

### 公开 API

运行时导出 `window.KinexMotion`：

```js
window.KinexMotion = {
  inspect(container),   // 校验 + 解析后的引用
  init(root),           // 扫描 root（默认 document）并初始化图表
  play(container),      // 校验并开始播放
  replay(container),    // play 的别名
  primitives,           // ["cause", "flow", "aggregate"]
  defaultDuration,      // 1100
};
```

`inspect(container)` 面对畸形标记绝不抛错，返回：

```js
{
  ok: boolean,
  primitive: "cause" | "flow" | "aggregate",
  errors: string[],
  from: { id, node } | null,
  to: { id, node } | null,
  via: [{ id, node }],
  inputs: [{ id, node }],
  target: { id, node } | null,
}
```

引用无法解析时，对应条目的 `node` 为 `null`。仅当 `errors` 为空时 `ok` 为 `true`。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 无障碍

- 保留可见的 `<figcaption>`，用文字解释关系。动效是增强，不是意义的唯一载体。
- 覆盖层 SVG 属于装饰，对辅助技术隐藏。
- `prefers-reduced-motion` 下跳过动效。
- 无 JS 阅读体验与静态 HTML 显示相同的节点和说明。
- 节点内容不要只靠颜色区分；显式标注来源、输入与目标。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 校验与 `kinex check`

`check-explain-motion` 提供 `check` 契约校验器。它用 `node-html-parser` 解析每个渲染页面，套用与运行时 `inspect` 相同的规则：

- `data-kx` 必须精确为 `cause`、`flow` 或 `aggregate`。
- 所选原语所需的引用属性必须存在且非空（`aggregate` 的 `data-kx-inputs` 至少两个 id）。
- 属于其他原语的属性、或任何未知 `data-kx-*` 属性均为错误。
- `data-kx-duration` 若存在，必须是 100–10000 之间的有限数。
- 每个引用 id 必须存在于同一图表内、嵌套 `[data-kx]` 容器之外；图表中使用的 id 必须唯一。
- `from` 与 `to` 不得相同；列表条目不得重复；`via` 不得重复 `from` 或 `to`；`aggregate` 的 target 不得同时列为输入。
- 拒绝嵌套 `[data-kx]` 容器。

含动效标记的页面会把校验结果连同渲染页路径（如 `posts/the-cache-stampede/index.html`）与容器错误消息报给 `check` 命令；一个图表可同时产生多条发现。`kinex check` 逐页打印消息并以 1 退出，附带类似 `Check failed: 2 problems in 1 pages.` 的汇总（计数覆盖所有渲染页）。`kinex build` 仍会成功以便预览站点；运行时把坏图表标为 `invalid` 而不破坏页面。

若页面含 `data-kx` 标记但 `explain-motion` 插件被禁用，`check-explain-motion` 会追加一条发现：

```
Page uses explanatory motion markup (data-kx), but the "explain-motion" plugin is disabled. Enable it or remove the markup.
```

`check-explain-motion` 故意**不**声明 `dependsOn: ["explain-motion"]`，因此保持激活并能报告这种不一致。禁用 `check-explain-motion` 会彻底移除校验器；若没有其他 `check` 校验器启用，`kinex check` 输出 `Checked <n> pages: no check validators enabled.` 并以 0 退出。两者都禁用则标记留在产物中，但绕过运行时与校验。

`validateMotionHtml(html)` 从 `CLI/plugins/check-explain-motion.js` 导出供程序化检查；返回英文错误字符串数组（有效时为空）。代码块中被转义的 HTML 示例不视为标记。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 样式与主题

`explain-motion.css` 消费 `/design/tokens.css` 与当前主题 `theme-tokens.css` 中的共享 Token：表面（`--paper-2`、`--line`、`--card`）、文本（`--ink`、`--muted`）、强调色（`--signal`、`--accent`）。图表自动跟随当前主题及其深色方案 Token。样式表也遵循 `prefers-reduced-motion` 处理过渡。

样式表仅注入含动效标记的页面，位于主题样式之后；自带基础图表布局与 `.kx-stage` 覆盖层规则。主题可以重设 `.kx-motion` 与 `.kx-node` 类而不改动运行时，前提是图表仍是定位容器且覆盖层几何与渲染盒一致。

<p align="center"><img src="assets/k-divider.svg" width="720" height="40" alt=""></p>

## 不包含

- 旧版种子演示中的其他动效原语（`branch`、`cycle`、`hierarchy`）不属于 Kinex。
- 不支持嵌套动效容器、滚动驱动时间轴与声明式脚本钩子。
- 运行时不发起网络请求，也不加载外部字体或图片。
