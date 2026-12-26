import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-floating-action-button",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-floating-action-button"],
		requires: ["core-types@0.1.0", "core-utils@0.1.0", "ui-atom-fab@0.1.0"],
	},
});

export default plugin;
