import { validateManifest, type ManifestIssue, type PluginDefinition } from "../sdk/index.ts";

export interface GraphIssue {
	code: string;
	message: string;
	pluginId?: string;
}

export interface ResolvedGraph {
	order: PluginDefinition[];
	byId: Map<string, PluginDefinition>;
	dependents: Map<string, Set<string>>;
	capabilityOwners: Map<string, string[]>;
	/** Theme identities (from theme.json) loaded alongside the plugin graph. */
	themes: Set<string>;
	issues: GraphIssue[];
}

interface Requirement {
	pluginId: string;
	version?: string;
}

function parseRequirement(raw: string): Requirement | null {
	const at = raw.indexOf("@");
	if (at === -1) return raw.length > 0 ? { pluginId: raw } : null;
	const pluginId = raw.slice(0, at);
	const version = raw.slice(at + 1);
	if (pluginId.length === 0 || version.length === 0) return null;
	return { pluginId, version };
}

/** Topological order over `requires`; returns the cycles it found instead of recursing forever. */
function sortByDependencies(
	plugins: Map<string, PluginDefinition>,
	issues: GraphIssue[],
): PluginDefinition[] {
	const state = new Map<string, "visiting" | "done">();
	const order: PluginDefinition[] = [];
	const stack: string[] = [];

	const visit = (id: string): void => {
		const current = state.get(id);
		if (current === "done") return;
		if (current === "visiting") {
			const start = stack.indexOf(id);
			const cycle = [...stack.slice(start), id].join(" -> ");
			issues.push({ code: "dependency-cycle", pluginId: id, message: `依赖成环：${cycle}` });
			return;
		}

		const plugin = plugins.get(id);
		if (!plugin) return;

		state.set(id, "visiting");
		stack.push(id);
		for (const raw of plugin.manifest.requires ?? []) {
			const requirement = parseRequirement(raw);
			if (requirement && plugins.has(requirement.pluginId)) {
				visit(requirement.pluginId);
			}
		}
		stack.pop();
		state.set(id, "done");
		order.push(plugin);
	};

	for (const id of plugins.keys()) visit(id);
	return order;
}

export function resolveGraph(
	definitions: PluginDefinition[],
	options: { kinexVersion: string; themes?: Iterable<string> },
): ResolvedGraph {
	const issues: GraphIssue[] = [];
	const byId = new Map<string, PluginDefinition>();
	const dependents = new Map<string, Set<string>>();
	const capabilityOwners = new Map<string, string[]>();

	for (const definition of definitions) {
		const id = definition.manifest?.id;
		if (!id) {
			issues.push({ code: "manifest-invalid", message: "插件缺少 manifest.id" });
			continue;
		}
		if (byId.has(id)) {
			issues.push({ code: "duplicate-plugin", pluginId: id, message: `插件 id 重复：${id}` });
			continue;
		}
		byId.set(id, definition);
	}

	for (const definition of byId.values()) {
		const manifestIssues: ManifestIssue[] = validateManifest(definition.manifest, options.kinexVersion);
		for (const issue of manifestIssues) {
			issues.push({ code: issue.code, pluginId: issue.pluginId, message: issue.message });
		}

		for (const capability of definition.manifest.provides ?? []) {
			const owners = capabilityOwners.get(capability) ?? [];
			owners.push(definition.manifest.id);
			capabilityOwners.set(capability, owners);
		}
	}

	for (const [capability, owners] of capabilityOwners) {
		if (owners.length > 1) {
			issues.push({
				code: "capability-conflict",
				message: `能力 "${capability}" 被多个插件同时提供：${owners.join(", ")}`,
			});
		}
	}

	for (const definition of byId.values()) {
		const id = definition.manifest.id;
		for (const raw of definition.manifest.requires ?? []) {
			const requirement = parseRequirement(raw);
			if (!requirement) {
				issues.push({
					code: "missing-dependency",
					pluginId: id,
					message: `插件 ${id} 的依赖声明 "${raw}" 无法解析`,
				});
				continue;
			}

			const target = byId.get(requirement.pluginId);
			if (!target) {
				issues.push({
					code: "missing-dependency",
					pluginId: id,
					message: `插件 ${id} 依赖的 ${requirement.pluginId} 未装载`,
				});
				continue;
			}
			if (requirement.version && target.manifest.version !== requirement.version) {
				issues.push({
					code: "version-mismatch",
					pluginId: id,
					message: `插件 ${id} 要求 ${requirement.pluginId}@${requirement.version}，实际 ${target.manifest.version}`,
				});
			}

			const set = dependents.get(requirement.pluginId) ?? new Set<string>();
			set.add(id);
			dependents.set(requirement.pluginId, set);
		}
	}

	const order = sortByDependencies(byId, issues);

	return { order, byId, dependents, capabilityOwners, themes: new Set(options.themes ?? []), issues };
}

/** Everything that transitively depends on `pluginId`, used for tenant-level circuit breaking. */
export function collectDependents(graph: ResolvedGraph, pluginId: string): Set<string> {
	const result = new Set<string>();
	const queue = [pluginId];
	while (queue.length > 0) {
		const current = queue.shift() as string;
		for (const dependent of graph.dependents.get(current) ?? []) {
			if (!result.has(dependent)) {
				result.add(dependent);
				queue.push(dependent);
			}
		}
	}
	return result;
}
