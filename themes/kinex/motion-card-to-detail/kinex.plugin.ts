import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { cardToDetailPreset } from "./preset.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "motion-card-to-detail",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["motion:card-to-detail"],
		requires: [],
	},
	motionPresets: [cardToDetailPreset],
});

export default plugin;
