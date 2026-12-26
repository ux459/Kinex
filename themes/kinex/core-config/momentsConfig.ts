import type { MomentsConfig } from "@kinex/theme/core-types/momentsConfig.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

export const momentsConfig: MomentsConfig = withUserConfig("moments", {
	enable: true,
	title: "$t:moments",
	description: "$t:momentsBanner",
});
