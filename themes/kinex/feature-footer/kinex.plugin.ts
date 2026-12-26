import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-footer",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:footer"],
		requires: ["core-config@0.1.0", "ui-atom-footer-bar@0.1.0"],
	},
});

export default plugin;
