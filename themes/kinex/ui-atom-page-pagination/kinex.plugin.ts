import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-atom-page-pagination",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-atom-page-pagination"],
		requires: ["core-styles@0.1.0", "core-utils@0.1.0", "ui-atom-icon@0.1.0"],
	},
});

export default plugin;
