import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { definePlugin } from "../../sdk/src/index.ts";
import { resolveGraph } from "../../runtime/src/graph.ts";
import {
	assertKinexArtifact,
	createBuildPlans,
	hashGraph,
	readBuildManifest,
	writeBuildManifest,
} from "../src/plan.ts";

function graphWith(version: string) {
	return resolveGraph(
		[
			definePlugin({
				manifest: {
					id: "theme",
					version,
					scope: "tenant",
					isolation: "in-process",
					kinex: "0.1.0",
					provides: ["theme"],
				},
			}),
		],
		{ kinexVersion: "0.1.0" },
	);
}

test("插件图哈希稳定，版本变化即变化", () => {
	const first = hashGraph(graphWith("0.1.0"));
	const second = hashGraph(graphWith("0.1.0"));
	const third = hashGraph(graphWith("0.1.1"));

	assert.equal(first, second);
	assert.notEqual(first, third);
});

test("静态产物按租户分目录，服务产物单独前缀", () => {
	const graph = graphWith("0.1.0");
	const staticPlans = createBuildPlans({
		rootDir: "/repo",
		graph,
		kinexVersion: "0.1.0",
		tenants: ["a", "b"],
	});
	const serverPlans = createBuildPlans({
		rootDir: "/repo",
		graph,
		kinexVersion: "0.1.0",
		tenants: ["a"],
		mode: "server",
	});

	assert.deepEqual(
		staticPlans.map((plan) => plan.outDir),
		[path.join("/repo", "dist", "a"), path.join("/repo", "dist", "b")],
	);
	assert.equal(serverPlans[0]?.outDir, path.join("/repo", "dist", "server-a"));
	assert.equal(staticPlans[0]?.manifest.pluginGraphHash, hashGraph(graph));
});

test("构建产物 manifest 可写可读，缺失时拒绝发布", () => {
	const dir = mkdtempSync(path.join(os.tmpdir(), "kinex-build-"));
	try {
		const plan = createBuildPlans({
			rootDir: dir,
			graph: graphWith("0.1.0"),
			kinexVersion: "0.1.0",
			tenants: ["tenant-a"],
		})[0];
		assert.ok(plan);

		assert.throws(() => assertKinexArtifact(plan.outDir), /缺少 \.kinex\/build\.json/);

		const manifestPath = writeBuildManifest(plan);
		const read = readBuildManifest(plan.outDir);
		assert.equal(read?.tenantId, "tenant-a");
		assert.equal(read?.plugins[0], "theme@0.1.0");
		assert.match(manifestPath, /\.kinex\/build\.json$/);
		assert.equal(assertKinexArtifact(plan.outDir).tenantId, "tenant-a");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
