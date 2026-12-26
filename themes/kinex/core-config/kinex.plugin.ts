import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "core-config",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["core:config"],
		requires: ["core-constants@0.1.0", "core-i18n@0.1.0", "core-types@0.1.0", "core-utils@0.1.0"],
	},
});

export default plugin;
