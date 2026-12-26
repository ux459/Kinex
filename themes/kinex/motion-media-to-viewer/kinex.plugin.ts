import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { mediaToViewerPreset } from "./preset.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "motion-media-to-viewer",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["motion:media-to-viewer"],
		requires: [],
	},
	motionPresets: [mediaToViewerPreset],
});

export default plugin;
