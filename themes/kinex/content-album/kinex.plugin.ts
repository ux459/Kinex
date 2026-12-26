import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "content-album",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["content:album"],
		requires: [],
	},
	contentTypes: [{
		id: "album",
		label: "Albums",
		route: "/albums",
		fields: {
			title: { type: "string", required: true },
			cover: { type: "string" },
			date: { type: "date" },
			images: { type: "json", multiple: true },
		},
	}],
});

export default plugin;
