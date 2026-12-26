import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-moment-card",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-moment-card"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-styles@0.1.0", "core-utils@0.1.0", "feature-article@0.1.0", "ui-atom-avatar@0.1.0", "ui-atom-icon@0.1.0", "ui-molecule-moment-gallery@0.1.0"],
	},
});

export default plugin;
