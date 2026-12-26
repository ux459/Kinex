import type { AboutConfig } from "@kinex/theme/core-types/aboutConfig.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

export const aboutConfig: AboutConfig = withUserConfig("about", {
	enable: true,
	title: "$t:about",
	description: "$t:about",
});
