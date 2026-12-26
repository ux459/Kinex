import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-moments",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:moments"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-styles@0.1.0", "feature-article@0.1.0", "feature-encryption@0.1.0", "ui-atom-button@0.1.0", "ui-atom-card@0.1.0", "ui-atom-chips@0.1.0", "ui-atom-icon@0.1.0", "ui-atom-loading-indicator@0.1.0", "ui-atom-text-field@0.1.0", "ui-molecule-moment-card@0.1.0", "ui-molecule-page-header@0.1.0"],
	},
});

export default plugin;
