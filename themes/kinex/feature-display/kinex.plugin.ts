import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-display",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:display"],
		requires: ["core-config@0.1.0", "core-constants@0.1.0", "core-i18n@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "ui-atom-accent-bar@0.1.0", "ui-atom-menu@0.1.0", "ui-atom-panel-stack@0.1.0", "ui-atom-segmented-button@0.1.0", "ui-atom-slider@0.1.0", "ui-atom-switch@0.1.0"],
	},
});

export default plugin;
