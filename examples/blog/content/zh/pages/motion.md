---
title: "会解释的动效"
eyebrow: "解释性动效"
summary: "一套小巧而严格的语法，用于描述因果、流转和汇聚图——纯 HTML，在构建时校验，并尊重读者的动效偏好。"
---

Kinex 把动效视为解释的一部分，而不是装饰。一张图用带 `data-kx` 属性的规范 HTML 写成；运行时为它添加信号、重放控件和 reduced-motion 路径。没有图形的页面不会加载运行时。

<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="mx-source" data-kx-via="mx-build,mx-runtime" data-kx-to="mx-signal">
  <div class="kx-motion-stage kx-motion-stage--flow">
    <div class="kx-node kx-node--source" id="mx-source">
      <span class="kx-node-title">Markdown + data-kx</span>
      <span class="kx-node-meta">触发器</span>
    </div>
    <div class="kx-node kx-node--via" id="mx-build">
      <span class="kx-node-title">kinex build</span>
      <span class="kx-node-meta">检查语法</span>
    </div>
    <div class="kx-node kx-node--via" id="mx-runtime">
      <span class="kx-node-title">kinex.js</span>
      <span class="kx-node-meta">按需加载</span>
    </div>
    <div class="kx-node kx-node--target" id="mx-signal">
      <span class="kx-node-title">动效</span>
      <span class="kx-node-meta">信号出现</span>
    </div>
  </div>
  <figcaption>流转：校验发生在构建阶段，而不是浏览器里。只有页面确实包含图形时，才会获取运行时。</figcaption>
</figure>

## 三种原语

1. **因果**把一个触发条件和一个结果配对。适用于过期、回归和单点故障。
2. **流转**按顺序排列从输入到结果的每一跳。适用于请求路径、流水线和决策树。
3. **汇聚**让许多输入落到同一个目标上。适用于流量洪峰、复合原因和成本失控。

每张图都是 Markdown 中的原始 HTML。没有组件库，也没有客户端框架。

```html
<figure class="kx-motion kx-motion--cause"
        data-kx="cause"
        data-kx-from="ttl-zero"
        data-kx-to="miss-storm">
  <div class="kx-motion-stage"> ... </div>
  <figcaption>一次过期，所有等待者。</figcaption>
</figure>
```

保持页面内 ID 唯一，为每个节点写标题，并写一段不依赖动画也能理解的图注。动画是增强，不是承载意义的唯一方式。

## 一套语法，检查两次

同一组三种原语由一份 JSON Schema（`schemaVersion: 1`）和运行时的 HTML 契约共同描述：

- `kinex check` 在构建发布前校验图形结构、唯一 ID、引用和时长。
- `kinex-motion validate` 同时按 Schema 和语义规则校验 JSON 文档，返回错误码和 JSON Pointer 路径。
- 包含动效标记的页面会获得 `/assets/kinex.js` 和 `/assets/explain-motion.css`。没有标记的页面不会。

## 把它带去离线环境

```sh
kinex-motion validate spec.json
kinex-motion compile spec.json
kinex-motion export spec.json --format svg
kinex-motion export spec.json --format embed
```

通过校验的规约可以完全离开浏览器。HTML 导出内嵌运行时和样式表；SVG 导出不含 JavaScript；嵌入片段是自包含的。导出结果是确定的，并且不会新增网络请求。

## 哪些不在范围内

动效的边界是有意设定的：

- 三种原语，没有任意关键帧或自定义缓动。
- 没有视频或 MP4 输出。
- 没有图表库、分析统计或外部字体。
- 不需要依赖动画才能理解图形。规范 HTML 才是事实来源。

## 试试看

[缓存雪崩](/zh/posts/the-cache-stampede/) 一文在同一个解释中使用了因果、流转和汇聚。[AI 接口](/zh/ai/) 展示生成后的规约如何被校验与修复。[文档](/zh/docs/#motion) 展示命令与主题契约。
