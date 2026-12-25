import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AstroIntegration } from "astro";

interface PluginPageLoader {
	(): Promise<{ file?: string }>;
}

interface PluginDefinitionLike {
	manifest: { id: string };
	pages?: Record<string, PluginPageLoader>;
}

interface SiteDefinitionLike {
	routes: Record<string, { plugin: string; page: string }>;
}

/**
 * Kinex route integration: reads kinex.boot.ts + kinex.site.ts, resolves each
 * plugin page loader, and injects routes whose page file now lives inside the
 * plugin (outside src/pages). File-based pages stay with Astro until the
 * migration finishes; injecting both would duplicate routes.
 */
export default function kinexRoutes(): AstroIntegration {
	return {
		name: "kinex:routes",
		hooks: {
			"astro:config:setup": async ({ config, injectRoute, logger }) => {
				const root = fileURLToPath(config.root);
				const bootPath = path.join(root, "kinex.boot.ts");
				const sitePath = path.join(root, "kinex.site.ts");
				if (!existsSync(bootPath) || !existsSync(sitePath)) return;

				const boot = (await import(pathToFileURL(bootPath).href)) as {
					default: { plugins: string[] };
				};
				const site = (await import(pathToFileURL(sitePath).href)) as {
					default: SiteDefinitionLike;
				};

				const plugins = new Map<string, PluginDefinitionLike>();
				for (const pluginPath of boot.default.plugins) {
					const mod = (await import(pathToFileURL(path.resolve(root, pluginPath)).href)) as {
						default?: PluginDefinitionLike;
						plugin?: PluginDefinitionLike;
					};
					const definition = mod.default ?? mod.plugin;
					if (definition) plugins.set(definition.manifest.id, definition);
				}

				let injected = 0;
				for (const [route, ref] of Object.entries(site.default.routes)) {
					const plugin = plugins.get(ref.plugin);
					const loader = plugin?.pages?.[ref.page];
					if (!loader) continue;

					const meta = await loader();
					if (!meta.file) continue;

					const normalized = meta.file.split(path.sep).join("/");
					if (normalized.includes("/src/pages/")) continue;
					if (route.includes("[")) continue;

					injectRoute({ pattern: route, entrypoint: meta.file });
					injected += 1;
				}

				if (injected > 0) {
					logger.info(`injected ${injected} plugin route(s) from kinex.site.ts`);
				}
			},
		},
	};
}
