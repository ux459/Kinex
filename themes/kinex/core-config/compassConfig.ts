import type { CompassConfig } from "@kinex/theme/core-types/compassConfig.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

export const compassConfig: CompassConfig = withUserConfig("compass", {
	enable: true,
	title: "$t:compass",
	description: "$t:compassBanner",
});
