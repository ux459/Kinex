import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "markdown-mermaid",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["markdown:mermaid"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-utils@0.1.0", "ui-molecule-mermaid-diagram-viewer@0.1.0"],
	},
});

export default plugin;
