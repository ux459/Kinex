import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { fileURLToPath } from "node:url";
const pageFile = (file: string) => () => Promise.resolve({ file: fileURLToPath(new URL(file, import.meta.url)) });

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "page-home",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["page:/"],
		requires: ["core-config@0.1.0", "core-layout@0.1.0", "core-utils@0.1.0", "feature-article@0.1.0", "ui-molecule-pagination@0.1.0"],
	},
	astroSetup: async (api) => {
		const patterns = (plugin.manifest.provides ?? []).filter((item) => item.startsWith("page:"));
		const loaders = Object.values(plugin.pages ?? {});
		for (let index = 0; index < patterns.length; index += 1) {
			const loader = loaders[index];
			if (!loader) {
				throw new Error(`[kinex] ${plugin.manifest.id} has no page loader for ${patterns[index]}`);
			}
			const page = (await loader()) as { file?: string };
			if (!page?.file) {
				throw new Error(`[kinex] ${plugin.manifest.id} page loader for ${patterns[index]} returned no file`);
			}
			// Home paginates through Astro's canonical `/[...page]` route, which emits `/` and `/2`, `/3`.
			const pattern = plugin.manifest.id === "page-home" ? "/[...page]" : patterns[index].slice("page:".length);
			api.routes.add({ pattern, entrypoint: page.file });
		}
	},
	pages: {
		Home: pageFile("./index.astro"),
	},
});

export default plugin;
