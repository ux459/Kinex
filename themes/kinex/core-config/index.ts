/**
 * 配置统一出口（barrel）：消费方一律 `import { xxx } from "./index.ts"`。
 *
 * 约定（详见本目录 README.md）：
 * - 值放在 `themes/kinex/core-config/<domain>Config.ts`，类型放在 `themes/kinex/core-types/<domain>Config.ts`；
 * - 存在反向依赖的模块（如 i18n/translation.ts 依赖 siteConfig）只允许从
 *   具体文件导入（`@/config/siteConfig`），禁止走本 barrel，避免循环依赖。
 */

export { aboutConfig } from "./aboutConfig.ts";
export { albumsConfig } from "./albumsConfig.ts";
export {
	animeConfig,
	resolveAnimeOptions,
	resolvedAnimeOptions,
} from "./animeConfig.ts";
export { announcementConfig } from "./announcementConfig.ts";
export {
	type ArticleDiscoveryOptions,
	type ArticleShareOptions,
	articleConfig,
	normalizeDiscoveryCount,
	resolveArticleDiscoveryOptions,
	resolveArticleShareOptions,
	resolveLastUpdatedNoticeOptions,
} from "./articleConfig.ts";
export {
	commentConfig,
	type ResolvedCommentOptions,
	resolveCommentOptions,
} from "./commentConfig.ts";
export { compassConfig } from "./compassConfig.ts";
export { contextMenuConfig } from "./contextMenuConfig.ts";
export { devicesConfig } from "./devicesConfig.ts";
export { expressiveCodeConfig } from "./expressiveCodeConfig.ts";
export { fabConfig } from "./fabConfig.ts";
export {
	fontConfig,
	resolvedFontOptions,
	resolveFontOptions,
} from "./fontConfig.ts";
export { footerConfig } from "./footerConfig.ts";
export { friendsConfig } from "./friendsConfig.ts";
export { gamesConfig } from "./gamesConfig.ts";
export { i18nConfig } from "./i18nConfig.ts";
export {
	imageBloomConfig,
	resolveImageBloomOptions,
} from "./imageBloomConfig.ts";
export { licenseConfig } from "./licenseConfig.ts";
export { llmsConfig } from "./llmsConfig.ts";
export { momentsConfig } from "./momentsConfig.ts";
export {
	clampMusicVolume,
	musicConfig,
	type ResolvedMusicOptions,
	resolveMusicOptions,
} from "./musicConfig.ts";
export { LinkPresets, navBarConfig } from "./navBarConfig.ts";
export { permalinkConfig } from "./permalinkConfig.ts";
export { POST_CARD_MIN_WIDTH, postListConfig } from "./postListConfig.ts";
export { profileConfig } from "./profileConfig.ts";
export { projectsConfig } from "./projectsConfig.ts";
export { seriesConfig } from "./seriesConfig.ts";
export { sidebarConfig } from "./sidebarConfig.ts";
export {
	getDefaultSpec,
	getDefaultStyle,
	resolveDisplaySettings,
	resolveTextureOptions,
	siteConfig,
} from "./siteConfig.ts";
export { skillsConfig } from "./skillsConfig.ts";
export { timelineConfig } from "./timelineConfig.ts";
export {
	type ResolvedUmamiOptions,
	resolveUmamiOptions,
	umamiConfig,
} from "./umamiConfig.ts";
