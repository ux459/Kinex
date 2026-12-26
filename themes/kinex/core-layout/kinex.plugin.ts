import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "core-layout",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["core:layout"],
		requires: ["core-config@0.1.0", "core-constants@0.1.0", "core-motion@0.1.0", "core-shell@0.1.0", "core-styles@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "feature-banner@0.1.0", "feature-category@0.1.0", "feature-footer@0.1.0", "feature-music@0.1.0", "feature-navigation@0.1.0", "feature-sidebar@0.1.0", "ui-atom-snackbar@0.1.0"],
	},
});

export default plugin;
