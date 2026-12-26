import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-banner",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:banner"],
		requires: ["core-config@0.1.0", "core-constants@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "ui-molecule-banner-waves@0.1.0"],
	},
});

export default plugin;
