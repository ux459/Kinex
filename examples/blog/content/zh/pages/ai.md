---
title: "AI 能校验的动效"
eyebrow: "AI 接口"
summary: "严格的 JSON 语法、JSON Schema、生成与修复提示词、精确错误路径、黄金样例和 MCP 接口——为让生成的解释可以被检查，而不只是被欣赏。"
---

生成式 UI 的难点不是产出内容，而是知道内容是否忠于主张。Kinex Motion 正是为这个缺口而生：模型写解释，Kinex 判断解释是否形式正确、内部一致且可导出。

## 循环

1. **生成。** 把 `SYSTEM_PROMPT` 和用户请求发送给宿主模型。Kinex 提供提示词、JSON Schema 和工具描述；它不调用模型、不存储密钥，也不管理对话。
2. **校验。** 同时检查结构与语义。未知字段会被拒绝，文本按纯文本处理并转义，文档级的 ID 与引用完整性会被强制执行。
3. **修复。** 用 `buildRepairPrompt(modelText, errors)` 把无效文本发回。模型重新输出整个对象，并针对报告的路径修复。Kinex 从不悄悄猜测。
4. **导出。** 把通过校验的文档编译为规范 `data-kx` HTML、自包含 HTML 产物、无 JavaScript 的动画 SVG，或可嵌入片段。

## 完整示例：checkout p99

仓库记录了一次完整过程：请求、无效的模型输出、修复后的文档，以及导出的产物。无效文件的时长超出了允许范围，并且引用了一个不存在的节点 `gc`。校验会同时报告两者，并附带 JSON Pointer 路径：

```json
{
  "ok": false,
  "errors": [
    {
      "code": "E_DURATION_RANGE",
      "path": "/figures/0/duration",
      "message": "duration must be a finite number between 100 and 10000 milliseconds."
    },
    {
      "code": "E_DANGLING_REF",
      "path": "/figures/0/inputs/2",
      "message": "Reference \"gc\" does not name a node in this figure."
    }
  ]
}
```

修复后的文档通过校验，然后被编译和导出。下面是用普通 HTML 渲染的修复后图形：

<figure class="kx-motion kx-motion--aggregate" data-kx="aggregate" data-kx-inputs="ai-pool,ai-cache,ai-gc" data-kx-target="ai-p99" data-kx-duration="1400">
  <div class="kx-motion-stage kx-motion-stage--aggregate">
    <div class="kx-inputs">
      <div class="kx-node kx-node--input" id="ai-pool">
        <span class="kx-node-title">连接池上限为 20</span>
        <span class="kx-node-meta">周一改动</span>
      </div>
      <div class="kx-node kx-node--input" id="ai-cache">
        <span class="kx-node-title">部署后缓存为空</span>
      </div>
      <div class="kx-node kx-node--input" id="ai-gc">
        <span class="kx-node-title">部署后 GC 暂停</span>
      </div>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="ai-p99">
      <span class="kx-node-title">p99 3 倍</span>
    </div>
  </div>
  <figcaption>更小的连接池和冷缓存在同一小时里放大了排队。</figcaption>
</figure>

## 保证与边界

- **离线且确定。** Schema、提示词、样例、评估器和 MCP 服务器使用 Node 内置模块与现有包依赖。产物内嵌运行时和样式表；不添加外部字体、脚本或网络请求。
- **有意严格。** 未知字段会被拒绝。所有文本都按纯文本处理，并在输出时转义。重复 ID、悬空引用、未使用节点、自引用和无效的汇聚数量都会被拒绝。
- **仅生成静态产物。** HTML、无 JavaScript 的动画 SVG 和嵌入片段。没有视频输出、任意关键帧或缓动，也没有 `schemaVersion: 1` 之外的自定义原语。
- **带版本。** 添加原语或更改契约需要新的 `schemaVersion`。Schema 和核心校验器会拒绝未知字段，而不是猜测。
- **不调用模型。** Kinex 不调用 LLM、不存储密钥、不管理对话。宿主模型负责生成；Kinex 负责校验、构建修复提示词、编译和导出。

## 接口范围

| 部件 | 位置 | 使用方式 |
| --- | --- | --- |
| JSON Schema | `src/motion/ai/schema/motion-spec.schema.json` | `kinex-motion schema` |
| 系统提示词 | `src/motion/ai/prompts.js` | `kinex-motion prompt` |
| 黄金样例 | `tests/fixtures/motion-ai/` | `kinex-motion eval` |
| MCP 服务器 | `src/motion/ai/adapter.js` | `kinex-motion mcp` |
| 完整示例 | `examples/explanation-layer/` | `node examples/explanation-layer/build.mjs` |

MCP 服务器通过 stdio 暴露 `kinex_motion_validate`、`kinex_motion_compile` 和 `kinex_motion_export`。语义失败会作为 `isError: true` 的工具结果返回，而不是协议错误。

## 试试这个循环

```sh
kinex-motion validate examples/explanation-layer/ai/checkout-p99-invalid.json
kinex-motion validate examples/explanation-layer/ai/checkout-p99.json
kinex-motion eval
```

通过校验的文档可以用 `kinex-motion compile` 检查，再用 `kinex-motion export <file> --format html|svg|embed` 导出。三种原语见[动效指南](/zh/motion/)，CLI 接口见[文档](/zh/docs/#ai)。
