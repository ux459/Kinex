import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
	KINEX_VERSION,
	defineConfigSchema,
	defineContentType,
	defineMotionPreset,
	definePlugin,
	type PluginDefinition,
} from "../../../packages/sdk/src/index.ts";

/** Points at the real Astro page file; fails at load time if the theme drifts. */
function pageFile(relative: string): () => Promise<{ file: string }> {
	const file = fileURLToPath(new URL(relative, import.meta.url));
	if (!existsSync(file)) {
		throw new Error(`theme-shirone 页面文件缺失：${relative}`);
	}
	return async () => ({ file });
}

const theme: PluginDefinition = {
	manifest: {
		id: "theme-shirone",
		version: "0.1.0",
		scope: "tenant",
		isolation: "in-process",
		kinex: KINEX_VERSION,
		provides: [
			"theme",
			"page:/",
			"page:/me",
			"page:/posts/[slug]",
			"page:/archive",
			"page:/about",
			"page:/albums",
			"page:/anime",
			"page:/categories",
			"page:/compass",
			"page:/devices",
			"page:/friends",
			"page:/games",
			"page:/moments",
			"page:/projects",
			"page:/series",
			"page:/skills",
			"page:/tags",
			"page:/timeline",
			"content:post",
			"content:moment",
			"content:album",
			"motion:card-to-detail",
			"motion:media-to-viewer",
			"motion:drawer",
		],
		permissions: ["db:read", "config:read", "motion:register", "admin:register"],
	},
	pages: {
		Home: pageFile("../../../src/pages/[...page].astro"),
		Me: pageFile("../../../src/pages/me.astro"),
		Post: pageFile("../../../src/pages/posts/[...slug].astro"),
		Archive: pageFile("../../../src/pages/archive.astro"),
		About: pageFile("../../../src/pages/about.astro"),
		Albums: pageFile("../../../src/pages/albums.astro"),
		Anime: pageFile("../../../src/pages/anime.astro"),
		Categories: pageFile("../../../src/pages/categories.astro"),
		Compass: pageFile("../../../src/pages/compass.astro"),
		Devices: pageFile("../../../src/pages/devices.astro"),
		Friends: pageFile("../../../src/pages/friends.astro"),
		Games: pageFile("../../../src/pages/games.astro"),
		Moments: pageFile("../../../src/pages/moments.astro"),
		Projects: pageFile("../../../src/pages/projects.astro"),
		Series: pageFile("../../../src/pages/series.astro"),
		SeriesDetail: pageFile("../../../src/pages/series/[slug]/index.astro"),
		Skills: pageFile("../../../src/pages/skills.astro"),
		Tags: pageFile("../../../src/pages/tags.astro"),
		Timeline: pageFile("../../../src/pages/timeline.astro"),
	},
	slots: {
		Profile: pageFile("../../../src/components/organisms/SideBar.astro"),
	},
	contentTypes: [
		defineContentType({
			id: "post",
			label: "文章",
			route: "/posts/[slug]",
			fields: {
				title: { type: "string", required: true },
				published: { type: "date" },
				updated: { type: "date" },
				description: { type: "string" },
				tags: { type: "string", multiple: true },
				category: { type: "string" },
				draft: { type: "boolean" },
				pinned: { type: "boolean" },
			},
		}),
		defineContentType({
			id: "moment",
			label: "瞬间",
			fields: {
				published: { type: "date" },
				content: { type: "string", required: true },
				images: { type: "media", multiple: true },
			},
		}),
		defineContentType({
			id: "album",
			label: "相册",
			route: "/albums",
			fields: {
				title: { type: "string", required: true },
				cover: { type: "media" },
				date: { type: "date" },
				images: { type: "media", multiple: true },
			},
		}),
	],
	config: defineConfigSchema({
		fields: {
			"site.title": { type: "string", group: "site" },
			"site.locale": { type: "string", enum: ["zh-CN", "zh-TW", "en", "ja"], default: "zh-CN", group: "site" },
			"site.banner": { type: "string", group: "appearance" },
			"motion.enabled": { type: "boolean", default: true, group: "motion" },
		},
	}),
	motionPresets: [
		defineMotionPreset({ id: "card-to-detail", durationMs: 320, easing: "cubic-bezier(0.2,0,0,1)", intensity: 1 }),
		defineMotionPreset({ id: "media-to-viewer", durationMs: 280, easing: "cubic-bezier(0.2,0,0,1)", intensity: 0.9 }),
		defineMotionPreset({ id: "drawer", durationMs: 240, easing: "cubic-bezier(0.2,0,0,1)", intensity: 0.8 }),
	],
	setup(ctx) {
		if (ctx.kind === "tenant") {
			ctx.logger.info(`theme-shirone 已挂载租户 ${ctx.tenantId}`);
		}
	},
};

export default theme;
