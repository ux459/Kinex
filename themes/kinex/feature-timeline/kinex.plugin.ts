import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-timeline",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:timeline"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-styles@0.1.0", "core-types@0.1.0", "ui-atom-card@0.1.0", "ui-atom-chips@0.1.0", "ui-molecule-page-header@0.1.0", "ui-molecule-timeline-card@0.1.0"],
	},
});

export default plugin;
