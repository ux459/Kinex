<div align="center">

<img src="./docs/assets/svg/kinex-logo.svg" width="96" height="96" alt="Kinex" />

# Kinex

**引导器 + 全插件运行时，用来构建站点。**

静态优先 · MySQL 配置 · 动效优先 · Astro 在里面，不在前面

</div>

![divider](./docs/assets/svg/divider-orbit.svg)

## Kinex 是什么

Kinex 是一个 TypeScript 站点运行时与构建编排器。唯一不是插件的部分是引导器：
它读取 `kinex.boot.ts`，导入该文件指定的运行时，调用 `start()`。加载器、插件
注册表、配置总线、数据库层、Astro 驱动、主题、后台与构建管线全都是插件。

- **Astro 是依赖，不是入口。** `kinex build` 调用 Astro 的程序化 `build()`；直接执行
  `astro build` 会被守卫拒绝。
- **静态为主，服务可选。** `kinex build` 产出 `dist/<tenant>/`；
  `kinex build --server` 与 `kinex serve` 走动态路径（3100 端口）。
- **配置与内容可存 MySQL。** 表结构和 Drizzle/mysql2 驱动已实现；数据库可达时静态构建会写入真实 `configVersion`，不可达时使用仓库内配置模块。
- **动效是一等公民。** 共享容器过渡围绕 View Transitions API 与动效 DSL 预设设计。

没有演示、没有模拟：文档里的命令都必须真实可跑，验证用真实构建而不是假数据。

## 当前进度

| 阶段 | 范围 | 状态 |
| --- | --- | --- |
| P0 | 引导器、插件运行时、SDK、CLI | 完成 |
| P1 | 表结构、租户隔离、配置总线、MySQL 驱动 | 完成 |
| P2 | 构建计划、产物 manifest、Astro 驱动、构建闸 | 完成 |
| P3 | 插件接管路由与渲染 | 完成：32 条路由均由主题页面与端点插件注入 |
| P4 | 后台、认证、构建队列、Webhook | 进行中：`kinex serve`（3100）已有 scrypt 登录、配置编辑、内容页创建、HMAC Webhook 与构建触发；队列待补 |
| P5 | 全站共享容器过渡 | 部分：MySQL 动效令牌驱动 CSS 变量；View Transitions 接入待做 |
| P6 | 远程插件安装、worker RPC | 未开始 |

所有页面与端点均来自 `themes/kinex/` 下的插件。主题插件把路由、内容 Schema
与动效预设登记进插件图；仓库不再有根 `src/` 目录，也没有文件路由页面目录。

## 快速开始

要求：Node.js >= 22.23.4、pnpm 11、MySQL 8 / MariaDB 10.11（`kinex db` 与读库构建需要）。

```bash
pnpm install

node packages/cli/bin.ts graph        # 插件图与能力归属
node packages/cli/bin.ts check        # 清单、站点 DSL、构建入口
node packages/cli/bin.ts build --dry-run
node packages/cli/bin.ts build        # 真实静态构建到 dist/<tenant>
node packages/cli/bin.ts db           # 表结构校验；db sql 输出 DDL
```

`pnpm build` 已指向 `kinex build`；`pnpm kinex` 转发到 CLI。

环境变量：`KINEX_TENANTS=default,staging` 指定 `--all` 构建的租户；
`KINEX_DATABASE_URL` 覆盖默认的本地连接串 `mysql://kinex:***@127.0.0.1:3306/kinex`。

## 目录结构

```
kinex.boot.ts                唯一自举清单
packages/bootstrapper        读清单 -> 导入运行时 -> start()
packages/sdk                 manifest、DSL、作用域上下文
packages/runtime             依赖图、能力、生命周期、隔离
packages/db                  表结构、租户存储、配置总线
packages/build               构建计划、图哈希、产物 manifest
packages/astro-driver        唯一允许调用 Astro 的地方
packages/cli                 kinex graph|check|build|serve|db
themes/kinex                 198 个主题插件：页面、端点、组件、内容与配置
content/                    文章、页面、规范、系列与动态（用户拥有）
data/                       类型化导航与页面数据
assets/                     本地字体与图片
config/                     生成的用户配置覆盖层与页脚
content.config.ts           项目根内容集合
docs/                       架构说明
docs/assets/svg             动效标识、分段装饰、流程演示、图标
```

![pipeline](./docs/assets/svg/demo-pipeline.svg)

## 插件契约

```ts
import { definePlugin } from "@kinex/sdk";

export default definePlugin({
  manifest: {
    id: "kinex",
    version: "0.1.0",
    scope: "tenant",            // singleton | tenant，必须声明
    isolation: "in-process",    // in-process | worker
    kinex: "0.1.0",             // 整体固定版本，必须精确匹配
    provides: ["theme", "page:/"],
    requires: [],
    permissions: ["db:read", "config:read", "motion:register"],
  },
  setup(ctx) { /* 单例插件用 tenants()；租户插件直接拿租户上下文 */ },
});
```

worker 插件不能声明页面、插槽或构建钩子：渲染必须留在构建主进程。MySQL 没有
原生 RLS，所以租户隔离在代码层强制：所有租户表都带 `tenant_id`，表结构校验与
存储层都会拒绝跨租户访问。

## 构建三道闸

1. `astro.config.mjs` 在缺少 `KINEX_BUILD=1` 时抛错，该变量只由 Kinex 驱动设置。
2. `kinex check` 扫描 `package.json`，发现直接 `astro build` 即报错。
3. `assertKinexArtifact` 拒绝任何缺少 `.kinex/build.json` 的 `dist/` 目录。

## 上游与许可

Kinex 使用 MIT 许可，并基于包含 [Fuwari](https://github.com/saicaca/fuwari)（作者 saicaca，MIT）在内的开源作品。项目与上游作者的版权声明均保留在 [LICENSE](./LICENSE)。

![divider](./docs/assets/svg/divider-flow.svg)
