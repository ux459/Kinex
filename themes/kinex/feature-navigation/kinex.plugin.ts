import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-navigation",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:navigation"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "feature-display@0.1.0", "feature-search@0.1.0", "ui-atom-icon@0.1.0", "ui-atom-icon-button@0.1.0", "ui-atom-menu@0.1.0", "ui-atom-progress-indicator@0.1.0"],
	},
});

export default plugin;
