import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-mermaid-diagram-viewer",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-mermaid-diagram-viewer"],
		requires: ["core-utils@0.1.0", "ui-atom-dialog@0.1.0", "ui-atom-floating-toolbar@0.1.0", "ui-atom-icon-button@0.1.0", "ui-atom-tooltip@0.1.0"],
	},
});

export default plugin;
