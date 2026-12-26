import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-anime-card",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-anime-card"],
		requires: ["core-config@0.1.0", "core-markdown@0.1.0", "core-utils@0.1.0", "ui-atom-icon@0.1.0", "ui-atom-progress-indicator@0.1.0", "ui-atom-skeleton@0.1.0"],
	},
});

export default plugin;
