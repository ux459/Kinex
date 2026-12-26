import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * posts schema 现由主题插件 `themes/kinex/content-post/schema.ts` 单一维护；
 * 根 `content.config.ts` 与包模式 `collections.ts` 必须引用同一份 schema，
 * 防止两条入口各自漂移。
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentConfig = readFileSync(join(root, "content.config.ts"), "utf8");
const collectionsTs = readFileSync(
	join(root, "packages/astro-driver/integration/collections.ts"),
	"utf8",
);
const schemaTs = readFileSync(
	join(root, "themes/kinex/content-post/schema.ts"),
	"utf8",
);

describe("posts schema parity", () => {
	it("both modes reuse the theme schema instead of redeclaring it", () => {
		assert.match(contentConfig, /@kinex\/theme\/content-post\/schema\.ts/);
		assert.match(collectionsTs, /content-post\/schema\.ts/);
		assert.doesNotMatch(contentConfig, /export const postSchema/);
	});

	it("declares the unlisted-post switch once in the theme schema", () => {
		assert.match(schemaTs, /\bhidden\s*:/);
	});
});
