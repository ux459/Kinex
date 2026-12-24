import assert from "node:assert/strict";
import test from "node:test";
import { definePlugin, type PluginDefinition, type PluginManifest } from "../../sdk/src/index.ts";
import { createServices } from "../src/contexts.ts";
import { resolveGraph } from "../src/graph.ts";
import { validateSite } from "../src/site.ts";
import { runSetup } from "../src/start.ts";

const silentLogger = {
	debug() {},
	info() {},
	warn() {},
	error() {},
};

function plugin(
	id: string,
	overrides: Partial<PluginManifest> = {},
	extra: Partial<PluginDefinition> = {},
): PluginDefinition {
	return definePlugin({
		manifest: {
			id,
			version: "0.1.0",
			scope: "tenant",
			isolation: "in-process",
			kinex: "0.1.0",
			...overrides,
		},
		...extra,
	});
}

test("租户插件按租户初始化，单例插件只初始化一次", async () => {
	const calls: string[] = [];
	const tenantPlugin = plugin("tenant-plugin", {}, {
		setup(ctx) {
			if (ctx.kind === "tenant") calls.push(`tenant:${ctx.tenantId}`);
		},
	});
	const singletonPlugin = plugin("singleton-plugin", { scope: "singleton" }, {
		setup(ctx) {
			if (ctx.kind === "singleton") calls.push(`singleton:${ctx.tenants().length}`);
		},
	});

	const graph = resolveGraph([tenantPlugin, singletonPlugin], { kinexVersion: "0.1.0" });
	const result = await runSetup(graph, {
		tenants: ["t1", "t2"],
		services: createServices({ logger: silentLogger }),
	});

	assert.deepEqual(result.started.sort(), ["singleton-plugin", "tenant-plugin"]);
	assert.deepEqual(calls.filter((call) => call.startsWith("tenant:")), ["tenant:t1", "tenant:t2"]);
	assert.deepEqual(calls.filter((call) => call.startsWith("singleton:")), ["singleton:2"]);
});

test("setup 失败会禁用插件及其依赖方", async () => {
	const broken = plugin("broken", {}, {
		setup() {
			throw new Error("boom");
		},
	});
	const dependent = plugin("dependent", { requires: ["broken"] });
	const healthy = plugin("healthy");

	const graph = resolveGraph([broken, dependent, healthy], { kinexVersion: "0.1.0" });
	const result = await runSetup(graph, {
		tenants: ["default"],
		services: createServices({ logger: silentLogger }),
	});

	assert.deepEqual(result.started, ["healthy"]);
	assert.equal(result.failed.get("broken")?.code, "setup-failed");
	assert.ok(result.disabled.has("broken"));
	assert.ok(result.disabled.has("dependent"));
	assert.ok(!result.disabled.has("healthy"));
});

test("单例插件访问未知租户会被拒绝", async () => {
	let captured: unknown;
	const singletonPlugin = plugin("singleton-plugin", { scope: "singleton" }, {
		setup(ctx) {
			if (ctx.kind !== "singleton") return;
			try {
				ctx.forTenant("nope");
			} catch (error) {
				captured = error;
			}
		},
	});

	const graph = resolveGraph([singletonPlugin], { kinexVersion: "0.1.0" });
	await runSetup(graph, {
		tenants: ["default"],
		services: createServices({ logger: silentLogger }),
	});

	assert.equal((captured as { code?: string }).code, "scope-violation");
});

test("站点路由引用不存在的页面时报 site-unknown-page", () => {
	const graph = resolveGraph(
		[plugin("theme", {}, { pages: { Home: async () => ({}) } })],
		{ kinexVersion: "0.1.0" },
	);
	const issues = validateSite(
		{
			plugins: ["theme"],
			routes: {
				"/": { key: "theme:Home", plugin: "theme", page: "Home" },
				"/missing": { key: "theme:Missing", plugin: "theme", page: "Missing" },
			},
		},
		graph,
	);
	assert.deepEqual(issues.map((issue) => issue.code), ["site-unknown-page"]);
});

test("内容页前缀与插件路由冲突时报 site-prefix-conflict", () => {
	const graph = resolveGraph(
		[plugin("theme", {}, { pages: { Post: async () => ({}) } })],
		{ kinexVersion: "0.1.0" },
	);
	const issues = validateSite(
		{
			plugins: ["theme"],
			routes: { "/posts/[slug]": { key: "theme:Post", plugin: "theme", page: "Post" } },
			contentPages: { prefix: "/posts" },
		},
		graph,
	);
	assert.deepEqual(issues.map((issue) => issue.code), ["site-prefix-conflict"]);
});

test("站点 DSL 引用未装载插件时报 site-unknown-plugin", () => {
	const graph = resolveGraph([plugin("theme")], { kinexVersion: "0.1.0" });
	const issues = validateSite({ plugins: ["ghost"], routes: {} }, graph);
	assert.deepEqual(issues.map((issue) => issue.code), ["site-unknown-plugin"]);
});
