#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { boot } from "../bootstrapper/index.ts";
import { createBuildPlans, scanDirectAstroBuilds, syncPagesFromDb, syncPostsFromDb, writeBuildManifest, writeConfigSnapshot, writeMotionCss } from "../build/index.ts";
import { runAstroBuild } from "../astro-driver/index.ts";
import {
	assertTenantColumns,
	createDbHandle,
	DEFAULT_TENANT_ID,
	databaseUrl,
	listConfig,
	migrationStatus,
	readConfigVersion,
	resolveTenant,
	runMigrations,
	schemaSql,
	seedDefaultTenant,
} from "../db/index.ts";
import { createAdminUser, createKinexServer } from "../server/index.ts";
import type { KinexRuntime } from "../runtime/start.ts";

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

function scanPluginBoundaries(rootDir: string): KinexRuntime["issues"] {
	const script = path.join(rootDir, "scripts", "check-plugin-boundaries.mjs");
	if (!existsSync(script)) return [];
	try {
		execFileSync(process.execPath, [script], {
			cwd: rootDir,
			stdio: "pipe",
			encoding: "utf8",
		});
		return [];
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string; message?: string };
		return [
			{
				code: "plugin-boundaries",
				message: (e.stderr || e.stdout || e.message || "boundary check failed").trim(),
			},
		];
	}
}

async function inspect(): Promise<{ runtime: KinexRuntime; code: number }> {
	const runtime = (await boot(rootDir, { tenants, resolveOnly: true })) as KinexRuntime;
	runtime.issues.push(...scanDirectAstroBuilds(rootDir));
	runtime.issues.push(...scanPluginBoundaries(rootDir));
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

			const configVersions = new Map<string, number>();
			try {
				const handle = createDbHandle();
				try {
					for (const tenantId of selected) {
						const resolved = await resolveTenant(handle.pool, tenantId);
						if (!resolved) {
							console.error(`未知租户 "${tenantId}"：数据库中没有对应的 id 或 slug`);
							return 1;
						}
						configVersions.set(tenantId, await readConfigVersion(handle.pool, resolved.id));
					}
				} finally {
					await handle.close();
				}
			} catch (error) {
				console.warn(`数据库不可用，configVersion 记为 0：${(error as Error).message}`);
			}

			const plans = selected.flatMap((tenantId) =>
				createBuildPlans({
					rootDir,
					graph: runtime.graph,
					kinexVersion: runtime.kinexVersion,
					tenants: [tenantId],
					mode,
					configVersion: configVersions.get(tenantId) ?? 0,
				}),
			);

			console.log(`kinex build · ${mode} · ${plans.length} 个租户`);
			for (const plan of plans) {
				console.log(
					`  ${plan.tenantId} -> ${path.relative(rootDir, plan.outDir)}  graph=${plan.manifest.pluginGraphHash}  config=v${plan.manifest.configVersion}`,
				);
			}

			if (args.includes("--dry-run")) {
				console.log("dry-run：未调用 Astro");
				return 0;
			}

			const configFile = path.join(rootDir, "config", "user-config.ts");
			const postsDir = path.join(rootDir, "content", "posts");
			const pagesDir = path.join(rootDir, "content", "pages");
			for (const plan of plans) {
				try {
					const handle = createDbHandle();
					try {
						const snapshot = await writeConfigSnapshot(handle.pool, plan.tenantId, configFile);
						console.log(
							`  配置快照：${snapshot.keys} 个键 / ${snapshot.domains} 个领域（MySQL）`,
						);
						const sync = await syncPostsFromDb(handle.pool, plan.tenantId, postsDir);
						console.log(
							`  内容同步：${sync.written} 篇（移除 ${sync.removed}，跳过 ${sync.skipped.length}）`,
						);
						const pageSync = await syncPagesFromDb(handle.pool, plan.tenantId, pagesDir);
						console.log(`  页面同步：${pageSync.written} 篇（移除 ${pageSync.removed}）`);
						const motion = await writeMotionCss(
							handle.pool,
							plan.tenantId,
							path.join(rootDir, "themes", "kinex", "core-motion", "kinex-motion.css"),
						);
						console.log(`  动效令牌：${motion.enabled ? `${motion.durationMs}ms` : "已关闭"}`);
					} finally {
						await handle.close();
					}
				} catch (error) {
					console.log(`  配置/内容：沿用仓库文件（${(error as Error).message}）`);
				}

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
			const portFlag = args.indexOf("--port");
			const port = portFlag === -1 ? 3100 : Number(args[portFlag + 1]);
			if (!Number.isInteger(port) || port <= 0 || port > 65535) {
				console.error("--port 需要一个合法端口");
				return 1;
			}
			await createKinexServer({ rootDir, port });
			console.log(`kinex serve：http://127.0.0.1:${port}/admin`);
			return 0;
		}

		case "admin": {
			const email = args[1];
			const password = args[2];
			if (!email || !password) {
				console.error("用法：kinex admin <email> <password>");
				return 1;
			}
			await createAdminUser(email, password);
			console.log(`管理员已写入：${email}`);
			return 0;
		}

		case "db": {
			const sub = args[1] ?? "status";
			const problems = assertTenantColumns();
			if (sub === "sql") {
				console.log(schemaSql());
				return problems.length > 0 ? 1 : 0;
			}
			if (problems.length > 0) {
				for (const problem of problems) console.error(`  ${problem}`);
				return 1;
			}

			const handle = createDbHandle();
			try {
				if (sub === "migrate") {
					const applied = await runMigrations(handle.pool);
					console.log(applied.length > 0 ? `已应用迁移：${applied.join(", ")}` : "没有待应用的迁移");
					return 0;
				}

				if (sub === "seed") {
					await runMigrations(handle.pool);
					await seedDefaultTenant(handle.pool);
					const rows = await listConfig(handle.pool, DEFAULT_TENANT_ID);
					console.log(`种子完成：${rows.length} 条配置`);
					for (const row of rows) {
						console.log(`  ${row.key} = ${JSON.stringify(row.value)} (v${row.version})`);
					}
					return 0;
				}

				if (sub === "status") {
					const status = await migrationStatus(handle.pool);
					const [rows] = await handle.pool.query(
						"SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE()",
					);
					const count = (rows as Array<{ count: number }>)[0]?.count ?? 0;
					console.log(`数据库 ${databaseUrl().replace(/:[^:@/]+@/, ":***@")}`);
					console.log(`表 ${count} 张；迁移已应用 ${status.applied.length} 个，待应用 ${status.pending.length} 个`);
					const configs = await listConfig(handle.pool, DEFAULT_TENANT_ID);
					for (const row of configs) {
						console.log(`  ${row.key} = ${JSON.stringify(row.value)} (v${row.version})`);
					}
					return 0;
				}

				console.error(`未知 db 子命令：${sub}（可用：sql / migrate / seed / status）`);
				return 1;
			} finally {
				await handle.close();
			}
		}

		default: {
			console.log(`Kinex · 引导器 + 全插件运行时

用法：
  kinex graph     打印插件图与能力归属
  kinex check     校验插件清单、站点 DSL 与构建入口
  kinex build     静态构建（--tenant <id> | --all，--server 出 SSR，--dry-run 只出计划）
  kinex serve     服务模式，默认 3100（/admin 登录、配置编辑、触发构建）
  kinex admin     创建或重置管理员：kinex admin <email> <password>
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
