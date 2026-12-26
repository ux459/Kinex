import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "content-moment",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["content:moment"],
		requires: [],
	},
	contentTypes: [{
		id: "moment",
		label: "Moments",
		fields: {
			published: { type: "date", required: true },
			content: { type: "string", required: true },
			images: { type: "json", multiple: true },
		},
	}],
});

export default plugin;
