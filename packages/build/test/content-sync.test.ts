import assert from "node:assert/strict";
import test from "node:test";
import { isValidSlug, renderPostMarkdown } from "../src/content-sync.ts";

test("slug 只允许小写、数字与短横线", () => {
	assert.equal(isValidSlug("hello-kinex"), true);
	assert.equal(isValidSlug("Hello-Kinex"), false);
	assert.equal(isValidSlug("../etc/passwd"), false);
	assert.equal(isValidSlug("-leading"), false);
});

test("DB 行渲染成带合法 frontmatter 的 markdown", () => {
	const markdown = renderPostMarkdown({
		slug: "hello-kinex",
		title: 'Hello "Kinex"',
		published_at: new Date("2026-12-25T00:00:00Z"),
		payload: {
			body: "# 你好",
			description: "第一篇",
			tags: ["Kinex", "Astro"],
			category: "日志",
			pinned: true,
		},
	});

	assert.match(markdown, /^---\n/);
	assert.match(markdown, /title: "Hello \\"Kinex\\""/);
	assert.match(markdown, /published: 2026-12-25/);
	assert.match(markdown, /tags: \["Kinex", "Astro"\]/);
	assert.match(markdown, /pinned: true/);
	assert.match(markdown, /\n---\n\n# 你好$/);
});
