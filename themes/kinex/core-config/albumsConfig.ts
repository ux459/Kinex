import type { AlbumsConfig } from "@kinex/theme/core-types/albumsConfig.ts";
import { withUserConfig } from "@kinex/theme/core-config/config-overlay.ts";

export const albumsConfig: AlbumsConfig = withUserConfig("albums", {
	enable: true,
	title: "$t:albums",
	description: "$t:albumsBanner",
});
