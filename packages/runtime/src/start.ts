import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
	KINEX_VERSION,
	type PluginDefinition,
	type SiteDefinition,
} from "../../sdk/src/index.ts";
import {
	createMotionRegistry,
	createServices,
	makeSingletonContext,
	makeTenantContext,
	type RuntimeServices,
} from "./contexts.ts";
import { KinexPluginError } from "./errors.ts";
import { collectDependents, resolveGraph, type GraphIssue, type ResolvedGraph } from "./graph.ts";
import { validateSite } from "./site.ts";

export interface StartOptions {
	rootDir: string;
	pluginPaths: string[];
	tenants?: readonly string[];
	kinexVersion?: string;
	services?: Partial<RuntimeServices>;
	resolveOnly?: boolean;
}

export interface SetupFailure {
	code: string;
	message: string;
	tenantId?: string;
}

export interface KinexRuntime {
	kinexVersion: string;
	graph: ResolvedGraph;
	site?: SiteDefinition;
	issues: GraphIssue[];
	started: string[];
	failed: Map<string, SetupFailure>;
	disabled: Set<string>;
}

async function importDefault(filePath: string): Promise<unknown> {
	const module = (await import(pathToFileURL(filePath).href)) as {
		default?: unknown;
		plugin?: unknown;
	};
	return module.default ?? module.plugin;
}

function isPluginDefinition(value: unknown): value is PluginDefinition {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as PluginDefinition).manifest === "object" &&
		typeof (value as PluginDefinition).manifest?.id === "string"
	);
}

function isSiteDefinition(value: unknown): value is SiteDefinition {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as SiteDefinition).plugins !== "undefined" &&
		typeof (value as SiteDefinition).routes === "object"
	);
}

async function loadPlugins(
	rootDir: string,
	pluginPaths: readonly string[],
): Promise<{ definitions: PluginDefinition[]; issues: GraphIssue[] }> {
	const definitions: PluginDefinition[] = [];
	const issues: GraphIssue[] = [];

	for (const pluginPath of pluginPaths) {
		const filePath = path.resolve(rootDir, pluginPath);
		if (!existsSync(filePath)) {
			issues.push({
				code: "manifest-invalid",
				message: `kinex.boot.ts 中的插件路径不存在：${pluginPath}`,
			});
			continue;
		}
		try {
			const definition = await importDefault(filePath);
			if (!isPluginDefinition(definition)) {
				issues.push({
					code: "manifest-invalid",
					message: `插件 ${pluginPath} 没有通过 definePlugin 导出有效的 manifest`,
				});
				continue;
			}
			definitions.push(definition);
		} catch (error) {
			issues.push({
				code: "manifest-invalid",
				message: `插件 ${pluginPath} 载入失败：${(error as Error).message}`,
			});
		}
	}

	return { definitions, issues };
}

async function loadSite(rootDir: string): Promise<{ site?: SiteDefinition; issues: GraphIssue[] }> {
	const sitePath = path.join(rootDir, "kinex.site.ts");
	if (!existsSync(sitePath)) return { issues: [] };
	try {
		const value = await importDefault(sitePath);
		if (!isSiteDefinition(value)) {
			return { issues: [{ code: "manifest-invalid", message: "kinex.site.ts 没有导出有效的站点定义" }] };
		}
		return { site: value, issues: [] };
	} catch (error) {
		return {
			issues: [{ code: "manifest-invalid", message: `kinex.site.ts 载入失败：${(error as Error).message}` }],
		};
	}
}

export interface RunSetupOptions {
	tenants: readonly string[];
	services: RuntimeServices;
}

export interface RunSetupResult {
	started: string[];
	failed: Map<string, SetupFailure>;
	disabled: Set<string>;
}

/** Per-plugin isolation: a failing setup disables the plugin and its dependents, never the whole tenant set. */
export async function runSetup(
	graph: ResolvedGraph,
	options: RunSetupOptions,
): Promise<RunSetupResult> {
	const started: string[] = [];
	const failed = new Map<string, SetupFailure>();
	const disabled = new Set<string>();

	for (const plugin of graph.order) {
		const id = plugin.manifest.id;
		if (disabled.has(id)) continue;

		try {
			if (plugin.manifest.scope === "tenant") {
				for (const tenantId of options.tenants) {
					await plugin.setup?.(makeTenantContext(tenantId, options.services));
				}
			} else {
				await plugin.setup?.(makeSingletonContext(options.tenants, options.services));
			}
			started.push(id);
		} catch (error) {
			const wrapped =
				error instanceof KinexPluginError
					? error
					: new KinexPluginError(`插件 ${id} setup 失败：${(error as Error).message}`, {
							code: "setup-failed",
							pluginId: id,
							cause: error,
						});
			failed.set(id, { code: wrapped.code, message: wrapped.message, tenantId: wrapped.tenantId });
			disabled.add(id);
			for (const dependent of collectDependents(graph, id)) disabled.add(dependent);
			options.services.logger.error(`插件已禁用：${id}（${wrapped.message}）`);
		}
	}

	return { started, failed, disabled };
}

export async function start(options: StartOptions): Promise<KinexRuntime> {
	const kinexVersion = options.kinexVersion ?? KINEX_VERSION;
	const tenants = options.tenants ?? ["default"];

	if (tenants.length === 0) {
		throw new KinexPluginError("至少需要一个租户", { code: "scope-violation" });
	}

	const loaded = await loadPlugins(options.rootDir, options.pluginPaths);
	const issues: GraphIssue[] = [...loaded.issues];

	const graph = resolveGraph(loaded.definitions, { kinexVersion });
	issues.push(...graph.issues);

	const siteResult = await loadSite(options.rootDir);
	issues.push(...siteResult.issues);
	if (siteResult.site) {
		issues.push(...validateSite(siteResult.site, graph));
	}

	const presets = graph.order.flatMap((plugin) => plugin.motionPresets ?? []);
	const services = createServices({
		...options.services,
		motion: options.services?.motion ?? createMotionRegistry(presets),
	});

	const runtime: KinexRuntime = {
		kinexVersion,
		graph,
		site: siteResult.site,
		issues,
		started: [],
		failed: new Map(),
		disabled: new Set(),
	};

	if (options.resolveOnly || issues.length > 0) {
		return runtime;
	}

	const setupResult = await runSetup(graph, { tenants, services });
	runtime.started = setupResult.started;
	runtime.failed = setupResult.failed;
	runtime.disabled = setupResult.disabled;

	return runtime;
}
