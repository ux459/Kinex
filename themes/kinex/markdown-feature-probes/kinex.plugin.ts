import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "markdown-feature-probes",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["markdown:feature-probes"],
		requires: ["core-markdown@0.1.0", "markdown-acfun@0.1.0", "markdown-artplayer@0.1.0", "markdown-audio-reader@0.1.0", "markdown-bilibili@0.1.0", "markdown-images@0.1.0", "markdown-youtube@0.1.0"],
	},
});

export default plugin;
