import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { drawerPreset } from "./preset.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "motion-drawer",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["motion:drawer"],
		requires: [],
	},
	motionPresets: [drawerPreset],
});

export default plugin;
