import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ResolvedGraph } from "../../runtime/src/graph.ts";

export type BuildMode = "static" | "server";

export interface BuildManifest {
	kinexVersion: string;
	tenantId: string;
	mode: BuildMode;
	pluginGraphHash: string;
	plugins: string[];
	configVersion: number;
	createdAt: string;
}

export interface BuildPlan {
	tenantId: string;
	mode: BuildMode;
	rootDir: string;
	outDir: string;
	manifest: BuildManifest;
}

/** Stable hash over the plugin graph: anything that changes rendering must change the hash. */
export function hashGraph(graph: ResolvedGraph): string {
	const hash = createHash("sha256");
	for (const plugin of graph.order) {
		const { id, version, scope, isolation } = plugin.manifest;
		hash.update(`${id}@${version}:${scope}:${isolation}\n`);
	}
	for (const [capability, owners] of graph.capabilityOwners) {
		hash.update(`${capability}=${owners.join(",")}\n`);
	}
	return hash.digest("hex").slice(0, 16);
}

export interface CreatePlansOptions {
	rootDir: string;
	graph: ResolvedGraph;
	kinexVersion: string;
	tenants: readonly string[];
	mode?: BuildMode;
	configVersion?: number;
}

/** Static builds are per tenant: dist/<tenant>. Server builds go to dist/server-<tenant>. */
export function createBuildPlans(options: CreatePlansOptions): BuildPlan[] {
	const mode = options.mode ?? "static";
	const graphHash = hashGraph(options.graph);
	const plugins = options.graph.order.map(
		(plugin) => `${plugin.manifest.id}@${plugin.manifest.version}`,
	);

	return options.tenants.map((tenantId) => {
		const outDir =
			mode === "static"
				? path.join(options.rootDir, "dist", tenantId)
				: path.join(options.rootDir, "dist", `server-${tenantId}`);

		return {
			tenantId,
			mode,
			rootDir: options.rootDir,
			outDir,
			manifest: {
				kinexVersion: options.kinexVersion,
				tenantId,
				mode,
				pluginGraphHash: graphHash,
				plugins,
				configVersion: options.configVersion ?? 0,
				createdAt: new Date().toISOString(),
			},
		};
	});
}

export function writeBuildManifest(plan: BuildPlan): string {
	mkdirSync(plan.outDir, { recursive: true });
	const manifestPath = path.join(plan.outDir, ".kinex", "build.json");
	mkdirSync(path.dirname(manifestPath), { recursive: true });
	writeFileSync(manifestPath, `${JSON.stringify(plan.manifest, null, "\t")}\n`);
	return manifestPath;
}

export function readBuildManifest(outDir: string): BuildManifest | null {
	const manifestPath = path.join(outDir, ".kinex", "build.json");
	if (!existsSync(manifestPath)) return null;
	return JSON.parse(readFileSync(manifestPath, "utf8")) as BuildManifest;
}

/** A dist directory without a Kinex manifest was produced outside the pipeline: reject it. */
export function assertKinexArtifact(outDir: string): BuildManifest {
	const manifest = readBuildManifest(outDir);
	if (!manifest) {
		throw new Error(`产物 ${outDir} 缺少 .kinex/build.json：该目录不是 Kinex 构建的，禁止发布`);
	}
	return manifest;
}
