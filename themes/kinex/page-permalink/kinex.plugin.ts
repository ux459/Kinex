import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { fileURLToPath } from "node:url";
const pageFile = (file: string) => () => Promise.resolve({ file: fileURLToPath(new URL(file, import.meta.url)) });

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "page-permalink",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["page:/[...permalink]"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-layout@0.1.0", "core-markdown@0.1.0", "core-utils@0.1.0", "feature-analytics@0.1.0", "feature-article@0.1.0", "feature-comment@0.1.0", "feature-encryption@0.1.0", "markdown-pipeline@0.1.0", "ui-atom-accent-bar@0.1.0", "ui-atom-card@0.1.0", "ui-atom-icon-button@0.1.0", "ui-molecule-image-wrapper@0.1.0", "ui-molecule-last-updated-notice@0.1.0", "ui-molecule-license@0.1.0", "ui-molecule-post-meta@0.1.0", "ui-molecule-series-card@0.1.0"],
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
			api.routes.add({ pattern: patterns[index].slice("page:".length), entrypoint: page.file });
		}
	},
	pages: {
		Permalink: pageFile("./index.astro"),
	},
});

export default plugin;
