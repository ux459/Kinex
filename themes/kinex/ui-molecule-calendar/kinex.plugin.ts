import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "ui-molecule-calendar",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["component:ui-molecule-calendar"],
		requires: ["feature-article@0.1.0", "core-config@0.1.0", "core-i18n@0.1.0", "core-types@0.1.0", "ui-molecule-calendar-view@0.1.0", "ui-molecule-widget-layout@0.1.0"],
	},
});

export default plugin;
