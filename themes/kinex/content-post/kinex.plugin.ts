import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "content-post",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["content:post"],
		requires: [],
	},
	contentTypes: [{
		id: "post",
		label: "Posts",
		route: "/posts/[slug]",
		fields: {
			title: { type: "string", required: true },
			published: { type: "date", required: true },
			updated: { type: "date" },
			description: { type: "string" },
			tags: { type: "json", multiple: true },
			category: { type: "string" },
			draft: { type: "boolean", default: false },
			pinned: { type: "boolean", default: false },
		},
	}],
});

export default plugin;
