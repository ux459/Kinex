import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-analytics",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:analytics"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "ui-atom-meta-icon@0.1.0"],
	},
});

export default plugin;
