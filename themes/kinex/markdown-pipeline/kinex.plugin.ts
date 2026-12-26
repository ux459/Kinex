import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "markdown-pipeline",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["markdown:pipeline"],
		requires: ["core-config@0.1.0", "core-markdown@0.1.0", "markdown-abbreviations@0.1.0", "markdown-acfun@0.1.0", "markdown-admonitions@0.1.0", "markdown-artplayer@0.1.0", "markdown-audio-reader@0.1.0", "markdown-bilibili@0.1.0", "markdown-collapse-panels@0.1.0", "markdown-content-annotations@0.1.0", "markdown-excerpt@0.1.0", "markdown-feature-probes@0.1.0", "markdown-fields@0.1.0", "markdown-github-card@0.1.0", "markdown-images@0.1.0", "markdown-includes@0.1.0", "markdown-marker@0.1.0", "markdown-mermaid@0.1.0", "markdown-option-groups@0.1.0", "markdown-reading-time@0.1.0", "markdown-spoiler@0.1.0", "markdown-steps@0.1.0", "markdown-trees@0.1.0", "markdown-youtube@0.1.0", "ui-molecule-markdown-table-viewer@0.1.0"],
	},
});

export default plugin;
