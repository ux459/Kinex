import { KINEX_VERSION, definePlugin, type PluginDefinition } from "../../../packages/sdk/index.ts";
import { fileURLToPath } from "node:url";

const plugin: PluginDefinition = definePlugin({
	manifest: {
		id: "feature-sidebar",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: ["feature:sidebar"],
		requires: ["core-config@0.1.0", "core-constants@0.1.0", "core-i18n@0.1.0", "core-types@0.1.0", "core-utils@0.1.0", "feature-analytics@0.1.0", "ui-atom-avatar@0.1.0", "ui-atom-button@0.1.0", "ui-atom-card@0.1.0", "ui-atom-fab@0.1.0", "ui-atom-icon@0.1.0", "ui-atom-icon-button@0.1.0", "ui-molecule-announcement@0.1.0", "ui-molecule-calendar@0.1.0", "ui-molecule-categories@0.1.0", "ui-molecule-floating-action-button@0.1.0", "ui-molecule-floating-tocpanel@0.1.0", "ui-molecule-series@0.1.0", "ui-molecule-sidebar-toc@0.1.0", "ui-molecule-site-stats@0.1.0", "ui-molecule-tags@0.1.0"],
	},
	slots: {
		Profile: () => Promise.resolve({ file: fileURLToPath(new URL("./SideBar.astro", import.meta.url)) }),
	},
});

export default plugin;
