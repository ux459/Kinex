import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-article",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:article"],
		requires: ["markdown-pipeline@0.1.0", "core-config@0.1.0", "core-i18n@0.1.0", "core-markdown@0.1.0", "core-styles@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "ui-atom-accent-bar@0.1.0", "ui-atom-button@0.1.0", "ui-atom-card@0.1.0", "ui-atom-dialog@0.1.0", "ui-atom-post-card@0.1.0", "ui-atom-progress-indicator@0.1.0", "ui-molecule-article-discovery-item@0.1.0"],
	},
});

export default plugin;
