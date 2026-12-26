import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "markdown-trees",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["markdown:trees"],
		requires: ["core-config@0.1.0", "core-i18n@0.1.0", "core-markdown@0.1.0", "core-utils@0.1.0"],
	},
});

export default plugin;
