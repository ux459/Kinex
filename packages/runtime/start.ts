import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
	KINEX_VERSION,
	type PluginDefinition,
	type SiteDefinition,
} from "../sdk/index.ts";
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

interface ThemeMetadata {
	id: string;
	name: string;
	version: string;
	kinex: string;
}

const THEME_KEYS = ["id", "name", "version", "kinex"] as const;

function readThemeMetadata(themeDir: string, kinexVersion: string): { meta?: ThemeMetadata; issues: GraphIssue[] } {
	const issues: GraphIssue[] = [];
	const file = path.join(themeDir, "theme.json");
	if (!existsSync(file)) {
		return { issues: [{ code: "theme-metadata", message: `主题目录缺少 theme.json：${themeDir}` }] };
	}
	let raw: unknown;
	try {
		raw = JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		return { issues: [{ code: "theme-metadata", message: `theme.json 解析失败：${(error as Error).message}` }] };
	}
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		return { issues: [{ code: "theme-metadata", message: "theme.json 必须是对象" }] };
	}
	const record = raw as Record<string, unknown>;
	const keys = Object.keys(record);
	for (const key of keys) {
		if (!(THEME_KEYS as readonly string[]).includes(key)) {
			issues.push({ code: "theme-metadata", message: `theme.json 含未允许字段 "${key}"（插件列表只能来自目录扫描）` });
		}
	}
	for (const key of THEME_KEYS) {
		if (typeof record[key] !== "string" || (record[key] as string).length === 0) {
			issues.push({ code: "theme-metadata", message: `theme.json 缺少数值字符串字段 "${key}"` });
		}
	}
	const expectedDir = path.basename(themeDir);
	if (typeof record.id === "string" && record.id !== expectedDir) {
		issues.push({ code: "theme-id-mismatch", message: `theme.json id "${record.id}" 与主题目录名 "${expectedDir}" 不一致` });
	}
	if (typeof record.kinex === "string" && record.kinex !== kinexVersion) {
		issues.push({ code: "theme-version-mismatch", message: `theme.json 要求 Kinex ${record.kinex}，当前运行时 ${kinexVersion}` });
	}
	return { meta: record as unknown as ThemeMetadata, issues };
}

/** Load either single plugin entry files or theme directories scanned as `<theme>/*\/kinex.plugin.ts`. */
async function loadPlugins(
	rootDir: string,
	pluginPaths: readonly string[],
	kinexVersion: string,
): Promise<{ definitions: PluginDefinition[]; themes: string[]; issues: GraphIssue[] }> {
	const definitions: PluginDefinition[] = [];
	const themes: string[] = [];
	const issues: GraphIssue[] = [];

	for (const pluginPath of pluginPaths) {
		const filePath = path.resolve(rootDir, pluginPath);
		if (!existsSync(filePath)) {
			issues.push({ code: "manifest-invalid", message: `kinex.boot.ts 中的插件路径不存在：${pluginPath}` });
			continue;
		}
		if (statSync(filePath).isDirectory()) {
			const { meta, issues: themeIssues } = readThemeMetadata(filePath, kinexVersion);
			issues.push(...themeIssues);
			if (meta) themes.push(meta.id);
			const entries = readdirSync(filePath, { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
				.map((entry) => entry.name)
				.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
			let loaded = 0;
			for (const dirName of entries) {
				const entryFile = path.join(filePath, dirName, "kinex.plugin.ts");
				if (!existsSync(entryFile)) continue;
				try {
					const definition = await importDefault(entryFile);
					if (!isPluginDefinition(definition)) {
						issues.push({ code: "manifest-invalid", message: `插件 ${dirName} 没有通过 definePlugin 导出有效的 manifest` });
						continue;
					}
					if (definition.manifest.id !== dirName) {
						issues.push({ code: "plugin-dir-mismatch", pluginId: definition.manifest.id, message: `插件目录名 "${dirName}" 与 manifest.id "${definition.manifest.id}" 不一致` });
						continue;
					}
					if (definition.manifest.scope !== "tenant" || definition.manifest.isolation !== "in-process" || definition.manifest.version !== "0.1.0") {
						issues.push({ code: "theme-plugin-contract", pluginId: dirName, message: `主题插件 ${dirName} 必须使用 scope:"tenant"、isolation:"in-process"、version:"0.1.0"` });
					}
					definitions.push(definition);
					loaded += 1;
				} catch (error) {
					issues.push({ code: "manifest-invalid", message: `插件 ${dirName} 载入失败：${(error as Error).message}` });
				}
			}
			const themeProviders = definitions.filter((d) => (d.manifest.provides ?? []).includes("theme"));
			if (meta && themeProviders.length !== 1) {
				issues.push({ code: "theme-capability", message: `主题 ${meta.id} 必须恰好有一个插件提供 "theme" 能力，实际 ${themeProviders.length} 个` });
			}
			if (!meta && loaded === 0) {
				issues.push({ code: "manifest-invalid", message: `目录 ${pluginPath} 中没有任何 kinex.plugin.ts` });
			}
			continue;
		}
		try {
			const definition = await importDefault(filePath);
			if (!isPluginDefinition(definition)) {
				issues.push({ code: "manifest-invalid", message: `插件 ${pluginPath} 没有通过 definePlugin 导出有效的 manifest` });
				continue;
			}
			definitions.push(definition);
		} catch (error) {
			issues.push({ code: "manifest-invalid", message: `插件 ${pluginPath} 载入失败：${(error as Error).message}` });
		}
	}

	return { definitions, themes, issues };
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

	const loaded = await loadPlugins(options.rootDir, options.pluginPaths, kinexVersion);
	const issues: GraphIssue[] = [...loaded.issues];

	const graph = resolveGraph(loaded.definitions, { kinexVersion, themes: loaded.themes });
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
