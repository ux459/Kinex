import type { ContextMenuConfig } from "@kinex/theme/core-types/contextMenuConfig.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

/** Optional desktop context-menu enhancement. */
export const contextMenuConfig: ContextMenuConfig = withUserConfig(
	"contextMenu",
	{
		enable: true,
		actions: ["copySelection", "backToTop", "sharePageLink"],
	},
);
