import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-friend-card",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-friend-card"],
		requires: ["ui-atom-avatar@0.1.0", "ui-atom-icon@0.1.0"],
	},
});

export default plugin;
