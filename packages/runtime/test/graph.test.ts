import assert from "node:assert/strict";
import test from "node:test";
import { definePlugin, type PluginDefinition, type PluginManifest } from "../../sdk/src/index.ts";
import { resolveGraph } from "../src/graph.ts";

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

function codes(issues: { code: string }[]): string[] {
	return issues.map((issue) => issue.code);
}

test("按 requires 生成拓扑顺序", () => {
	const graph = resolveGraph([plugin("a", { requires: ["b@0.1.0"] }), plugin("b")], {
		kinexVersion: "0.1.0",
	});
	assert.deepEqual(
		graph.order.map((item) => item.manifest.id),
		["b", "a"],
	);
	assert.deepEqual(graph.issues, []);
});

test("依赖成环时报 dependency-cycle", () => {
	const graph = resolveGraph([plugin("a", { requires: ["b"] }), plugin("b", { requires: ["a"] })], {
		kinexVersion: "0.1.0",
	});
	assert.ok(codes(graph.issues).includes("dependency-cycle"));
});

test("缺失依赖时报 missing-dependency", () => {
	const graph = resolveGraph([plugin("a", { requires: ["missing"] })], { kinexVersion: "0.1.0" });
	assert.ok(codes(graph.issues).includes("missing-dependency"));
});

test("依赖版本不符时报 version-mismatch", () => {
	const graph = resolveGraph([plugin("a", { requires: ["b@0.9.0"] }), plugin("b")], {
		kinexVersion: "0.1.0",
	});
	assert.ok(codes(graph.issues).includes("version-mismatch"));
});

test("同一能力被重复提供时报 capability-conflict", () => {
	const graph = resolveGraph(
		[plugin("a", { provides: ["theme"] }), plugin("b", { provides: ["theme"] })],
		{ kinexVersion: "0.1.0" },
	);
	assert.ok(codes(graph.issues).includes("capability-conflict"));
});

test("Kinex 版本固定：清单版本不一致直接报错", () => {
	const graph = resolveGraph([plugin("a", { kinex: "0.0.9" })], { kinexVersion: "0.1.0" });
	assert.ok(codes(graph.issues).includes("kinex-version-mismatch"));
});

test("worker 插件不能声明页面入口", () => {
	assert.throws(
		() =>
			definePlugin({
				manifest: {
					id: "remote",
					version: "0.1.0",
					scope: "singleton",
					isolation: "worker",
					kinex: "0.1.0",
				},
				pages: { Home: async () => ({}) },
			}),
		/worker 插件/,
	);
});

test("worker 插件不能提供渲染能力", () => {
	const graph = resolveGraph(
		[
			plugin("remote", {
				isolation: "worker",
				provides: ["page:/"],
			}),
		],
		{ kinexVersion: "0.1.0" },
	);
	assert.ok(codes(graph.issues).includes("worker-rendering"));
});

test("重复插件 id 只保留一个", () => {
	const graph = resolveGraph([plugin("a"), plugin("a")], { kinexVersion: "0.1.0" });
	assert.equal(graph.byId.size, 1);
	assert.ok(codes(graph.issues).includes("duplicate-plugin"));
});
