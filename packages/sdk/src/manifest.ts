export type PluginScope = "singleton" | "tenant";
export type PluginIsolation = "in-process" | "worker";

export type PluginPermission =
	| "db:read"
	| "db:write"
	| "config:read"
	| "config:write"
	| "admin:register"
	| "motion:register"
	| "build:hook"
	| "webhook:handle"
	| "data:provide";

export interface PluginManifest {
	id: string;
	version: string;
	scope: PluginScope;
	isolation: PluginIsolation;
	/** Exact Kinex version this plugin was built against (fixed versioning). */
	kinex: string;
	provides?: string[];
	requires?: string[];
	permissions?: PluginPermission[];
	configSchema?: string;
}

export interface ManifestIssue {
	pluginId: string;
	code: string;
	message: string;
}

const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** Capabilities a worker-isolated plugin may never provide: rendering runs in-process. */
const RENDERING_CAPABILITY_PREFIXES = ["page:", "component:", "integration:", "markdown:"];

export function validateManifest(manifest: PluginManifest, kinexVersion: string): ManifestIssue[] {
	const issues: ManifestIssue[] = [];
	const push = (code: string, message: string) => {
		issues.push({ pluginId: manifest.id, code, message });
	};

	if (!ID_PATTERN.test(manifest.id)) {
		push("manifest-id", `插件 id "${manifest.id}" 不符合小写短横线命名规范`);
	}
	if (!VERSION_PATTERN.test(manifest.version)) {
		push("manifest-version", `插件 ${manifest.id} 的 version "${manifest.version}" 不是合法 semver`);
	}
	if (!VERSION_PATTERN.test(manifest.kinex)) {
		push("manifest-kinex", `插件 ${manifest.id} 的 kinex "${manifest.kinex}" 必须是精确版本号`);
	}
	if (manifest.kinex !== kinexVersion) {
		push(
			"kinex-version-mismatch",
			`插件 ${manifest.id} 要求 Kinex ${manifest.kinex}，当前运行时 ${kinexVersion}`,
		);
	}
	if (manifest.scope !== "singleton" && manifest.scope !== "tenant") {
		push("manifest-scope", `插件 ${manifest.id} 的 scope 必须是 singleton 或 tenant`);
	}
	if (manifest.isolation !== "in-process" && manifest.isolation !== "worker") {
		push("manifest-isolation", `插件 ${manifest.id} 的 isolation 必须是 in-process 或 worker`);
	}

	if (manifest.isolation === "worker") {
		for (const capability of manifest.provides ?? []) {
			if (RENDERING_CAPABILITY_PREFIXES.some((prefix) => capability.startsWith(prefix))) {
				push(
					"worker-rendering",
					`worker 插件 ${manifest.id} 不能提供渲染能力 "${capability}"，渲染必须在构建主进程内`,
				);
			}
		}
		if ((manifest.permissions ?? []).includes("build:hook")) {
			push("worker-build-hook", `worker 插件 ${manifest.id} 不能申请 build:hook`);
		}
	}

	return issues;
}
