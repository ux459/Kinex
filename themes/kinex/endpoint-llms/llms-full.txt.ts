import { getListedPosts } from "@kinex/theme/feature-article/content-utils.ts";
import { generateLlmsFullTxt } from "@kinex/theme/core-config/llms-utils.ts";
import { isEncryptedPost } from "@kinex/theme/core-utils/post-encryption.ts";
import type { APIContext, APIRoute } from "astro";
import { llmsConfig, siteConfig } from "@kinex/theme/core-config/index.ts";

export const GET: APIRoute = async (context: APIContext) => {
	if (!llmsConfig.enable || !llmsConfig.generateFull) {
		return new Response(null, { status: 404 });
	}

	const siteUrl = (
		context.site?.href ??
		siteConfig.site ??
		"https://cobo.zh.kg"
	).replace(/\/$/, "");
	// 列出版：未列出（hidden）文章不进 llms-full.txt
	const allPosts = await getListedPosts();

	// 严格安全与隐私过滤：排除加密文章、草稿以及黑名单标签/分类
	const publicPosts = allPosts.filter((post) => {
		if (isEncryptedPost(post.data)) return false;
		if (post.data.draft) return false;
		if (
			llmsConfig.excludeTags?.length &&
			post.data.tags?.some((t) => llmsConfig.excludeTags?.includes(t))
		) {
			return false;
		}
		if (
			llmsConfig.excludeCategories?.length &&
			post.data.category &&
			llmsConfig.excludeCategories.includes(post.data.category)
		) {
			return false;
		}
		return true;
	});

	const content = generateLlmsFullTxt({
		posts: publicPosts,
		baseUrl: siteUrl,
		config: llmsConfig,
		siteTitle: siteConfig.title,
	});

	return new Response(content, {
		headers: {
			"Content-Type": "text/markdown; charset=utf-8",
			"Cache-Control": "public, max-age=86400",
		},
	});
};
