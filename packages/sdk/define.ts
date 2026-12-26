import type {
	ConfigSchema,
	ContentTypeDefinition,
	MotionPreset,
	SiteDefinition,
} from "./dsl.ts";
import type { ThemePluginApi } from "./plugin-api.ts";
import type { PluginContext } from "./context.ts";
import type { PluginManifest } from "./manifest.ts";

export interface PluginDefinition {
	manifest: PluginManifest;
	/** Runs after the dependency graph is resolved: once for singletons, once per tenant otherwise. */
	setup?: (ctx: PluginContext) => void | Promise<void>;
	/** Astro-process hook run in dependency order before user scripts. */
	astroSetup?: (api: ThemePluginApi) => void | Promise<void>;
	/** Renderable pages, referenced from the site DSL as `plugin:name`. */
	pages?: Record<string, () => Promise<unknown>>;
	/** Named slots (sidebar widgets, admin panels) referenced as `plugin:name`. */
	slots?: Record<string, () => Promise<unknown>>;
	contentTypes?: ContentTypeDefinition[];
	config?: ConfigSchema;
	motionPresets?: MotionPreset[];
	/** Optional site fragment a theme ships with; merged by `kinex.site.ts` owners only. */
	site?: SiteDefinition;
}

export function definePlugin(definition: PluginDefinition): PluginDefinition {
	const { manifest, pages, slots } = definition;

	if (manifest.isolation === "worker") {
		const rendering = [...Object.keys(pages ?? {}), ...Object.keys(slots ?? {})];
		if (rendering.length > 0) {
			throw new Error(
				`worker 插件 ${manifest.id} 不能声明渲染入口（${rendering.join(", ")}）：渲染必须在构建主进程内执行`,
			);
		}
	}

	for (const name of Object.keys(pages ?? {})) {
		if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) {
			throw new Error(`插件 ${manifest.id} 的页面名 "${name}" 必须使用 PascalCase`);
		}
	}

	return definition;
}
