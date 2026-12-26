import rss from "@astrojs/rss";
import { escapeXml, getFeedPosts } from "@kinex/theme/feature-article/feed.ts";
import type { APIContext } from "astro";
import { siteConfig } from "@kinex/theme/core-config/index.ts";

export async function GET(context: APIContext): Promise<Response> {
	const site = context.site ?? new URL(siteConfig.site);
	const posts = await getFeedPosts(site);

	return rss({
		title: siteConfig.title,
		description: siteConfig.subtitle || "No description",
		site: site.href,
		items: posts.map((post) => ({
			title: post.title,
			pubDate: post.pubDate,
			description: post.description,
			link: post.link,
			content: post.contentHtml,
		})),
		customData: `<language>${escapeXml(siteConfig.lang)}</language>`,
	});
}
