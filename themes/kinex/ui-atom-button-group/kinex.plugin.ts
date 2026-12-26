import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-atom-button-group",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-atom-button-group"],
		requires: ["ui-atom-menu@0.1.0", "ui-atom-toggle-button@0.1.0"],
	},
});

export default plugin;
