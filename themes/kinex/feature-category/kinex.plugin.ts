import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-category",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:category"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "feature-article@0.1.0", "ui-atom-card@0.1.0", "ui-atom-chip@0.1.0"],
	},
});

export default plugin;
