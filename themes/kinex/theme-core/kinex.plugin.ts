import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { themeMeta } from "./theme.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "theme-core",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["theme", "core:theme-core"],
		requires: [],
	},
	setup(ctx) {
		ctx.logger.info("[theme] theme-core ready", themeMeta);
	},
});

export default plugin;
