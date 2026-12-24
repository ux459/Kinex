#!/usr/bin/env node
import path from "node:path";
import { boot } from "../../bootstrapper/src/index.ts";
import { createBuildPlans, scanDirectAstroBuilds, writeBuildManifest } from "../../build/src/index.ts";
import { runAstroBuild } from "../../astro-driver/src/index.ts";
import { assertTenantColumns, schemaSql, tables } from "../../db/src/index.ts";
import type { KinexRuntime } from "../../runtime/src/start.ts";

const args = process.argv.slice(2);
const command = args[0] ?? "help";
const rootDir = process.cwd();
const tenants = process.env.KINEX_TENANTS?.split(",")
	.map((item) => item.trim())
	.filter(Boolean);

function printIssues(runtime: KinexRuntime): void {
	for (const issue of runtime.issues) {
		const scope = issue.pluginId ? ` [${issue.pluginId}]` : "";
		console.error(`  ${issue.code}${scope}: ${issue.message}`);
	}
}

async function inspect(): Promise<{ runtime: KinexRuntime; code: number }> {
	const runtime = (await boot(rootDir, { tenants, resolveOnly: true })) as KinexRuntime;
	runtime.issues.push(...scanDirectAstroBuilds(rootDir));
	return { runtime, code: runtime.issues.length > 0 ? 1 : 0 };
}

async function main(): Promise<number> {
	switch (command) {
		case "graph": {
			const { runtime, code } = await inspect();
			console.log(`Kinex ${runtime.kinexVersion} · ${runtime.graph.order.length} 个插件`);
			runtime.graph.order.forEach((plugin, index) => {
				const { id, version, scope, isolation } = plugin.manifest;
				console.log(`  ${index + 1}. ${id}@${version} scope=${scope} isolation=${isolation}`);
			});
			if (runtime.graph.capabilityOwners.size > 0) {
				console.log("能力归属：");
				for (const [capability, owners] of runtime.graph.capabilityOwners) {
					console.log(`  ${capability} -> ${owners.join(", ")}`);
				}
			}
			if (runtime.site) {
				console.log(`站点路由 ${Object.keys(runtime.site.routes).length} 条，内容页前缀 ${runtime.site.contentPages?.prefix ?? "未设置"}`);
			}
			printIssues(runtime);
			return code;
		}

		case "check": {
			const { runtime, code } = await inspect();
			if (code === 0) {
				console.log(
					`kinex check 通过：${runtime.graph.order.length} 个插件，${Object.keys(runtime.site?.routes ?? {}).length} 条路由`,
				);
				return 0;
			}
			console.error("kinex check 未通过：");
			printIssues(runtime);
			return 1;
		}

		case "build": {
			const { runtime, code } = await inspect();
			if (code !== 0) {
				console.error("插件图或构建入口存在问题，构建已中止：");
				printIssues(runtime);
				return 1;
			}

			const mode = args.includes("--server") ? "server" : "static";
			const tenantFlag = args.indexOf("--tenant");
			const tenantArg = tenantFlag === -1 ? undefined : args[tenantFlag + 1];
			if (tenantFlag !== -1 && !tenantArg) {
				console.error("--tenant 需要一个租户 id");
				return 1;
			}
			const selected = tenantArg ? [tenantArg] : (tenants ?? ["default"]);

			const plans = createBuildPlans({
				rootDir,
				graph: runtime.graph,
				kinexVersion: runtime.kinexVersion,
				tenants: selected,
				mode,
			});

			console.log(`kinex build · ${mode} · ${plans.length} 个租户`);
			for (const plan of plans) {
				console.log(
					`  ${plan.tenantId} -> ${path.relative(rootDir, plan.outDir)}  graph=${plan.manifest.pluginGraphHash}`,
				);
			}

			if (args.includes("--dry-run")) {
				console.log("dry-run：未调用 Astro");
				return 0;
			}

			for (const plan of plans) {
				await runAstroBuild({
					rootDir,
					tenantId: plan.tenantId,
					mode: plan.mode,
					outDir: plan.outDir,
				});
				const manifestPath = writeBuildManifest(plan);
				console.log(`已产出 ${manifestPath}`);
			}
			return 0;
		}

		case "serve": {
			console.error("kinex serve：服务模式将在 P4 接线（默认端口 3100）。");
			return 2;
		}

		case "db": {
			const problems = assertTenantColumns();
			if (args[1] === "sql") {
				console.log(schemaSql());
				return problems.length > 0 ? 1 : 0;
			}
			const scoped = tables.filter((table) => table.tenantScoped).length;
			console.log(`数据表 ${tables.length} 张，其中租户隔离 ${scoped} 张`);
			if (problems.length > 0) {
				for (const problem of problems) console.error(`  ${problem}`);
				return 1;
			}
			console.log("tenant 列与索引校验通过。`kinex db sql` 输出 DDL；MySQL 连接与迁移执行待 P1 收尾。");
			return 0;
		}

		default: {
			console.log(`Kinex · 引导器 + 全插件运行时

用法：
  kinex graph     打印插件图与能力归属
  kinex check     校验插件清单、站点 DSL 与构建入口
  kinex build     静态构建（--tenant <id> | --all，--server 出 SSR，--dry-run 只出计划）
  kinex serve     服务模式，默认 3100（P4 接线）
  kinex db        表结构校验；kinex db sql 输出 DDL

环境变量：
  KINEX_TENANTS   逗号分隔的租户列表，默认 default`);
			return command === "help" || command === "--help" ? 0 : 1;
		}
	}
}

main()
	.then((code) => {
		process.exitCode = code;
	})
	.catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
