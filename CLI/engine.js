import { spawnSync } from "node:child_process";
import { createMcpHandler } from "./motion/ai/adapter.js";

// Kinex 0.1.8 engine: self-handles motion, Skill and MCP without a template kernel.

export const SKILLS = [
  { id: "astro-build", description: "强制使用 Astro 构建 Theme/Website（npm run build:website）" },
  { id: "dsl", description: "声明式 DSL：@section / @data / motion 编译为 Astro 数据模块" },
  { id: "explain-motion", description: "cause / flow / aggregate 解释动效与 data-kx 校验" },
  { id: "scroll-hijack", description: "增强分段滚动劫持与四条退出路径" },
  { id: "mcp-motion", description: "通过 kinex-motion mcp 提供 JSON-RPC 2.0 动效工具" },
  { id: "deploy", description: "推送 main 触发 GitHub Actions 发布至 kinex.cobo.zh.kg" },
];

export function listSkills() {
  return SKILLS.map((skill) => ({ ...skill }));
}

export function listMcpTools() {
  const handler = createMcpHandler();
  const response = handler.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/list",
  });
  return [
    ...(response.result?.tools ?? []),
    {
      name: "kinex_skill_list",
      description: "列出 Kinex 0.1.8 内置引擎 Skill",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "kinex_engine_info",
      description: "返回引擎版本、Astro 构建器与可选 PHP 网关状态",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
  ];
}

// PHP is an optional dependency only; default disabled and never required to build.
export function phpGatewayState() {
  const probe = spawnSync("php", ["-v"], { encoding: "utf8", stdio: "ignore" });
  const available = probe.status === 0;
  return {
    available,
    enabled: false,
    required: false,
    note: "PHP 仅在显式启用动态网关时才需要；静态构建与 P2P 分发零 PHP 依赖。",
  };
}
