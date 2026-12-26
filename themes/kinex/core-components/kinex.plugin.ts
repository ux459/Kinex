import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "core-components",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["core:components"],
		requires: [],
	},
});

export default plugin;
