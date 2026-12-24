import assert from "node:assert/strict";
import test from "node:test";
import {
	defineConfigSchema,
	defineContentType,
	defineMotionPreset,
	defineSite,
	page,
} from "../../sdk/src/index.ts";

test("defineSite 拒绝与插件路由冲突的内容页前缀", () => {
	assert.throws(
		() =>
			defineSite({
				plugins: ["theme"],
				routes: { "/posts/[slug]": page("theme:Post") },
				contentPages: { prefix: "/posts" },
			}),
		/冲突/,
	);
});

test("defineConfigSchema 只接受基础子集字段", () => {
	assert.throws(
		() =>
			defineConfigSchema({
				fields: { apiKey: { type: "string", secret: true } as never },
			}),
		/未支持的语义/,
	);
});

test("defineContentType 要求字段与合法 id", () => {
	assert.throws(() => defineContentType({ id: "Bad-Id", label: "x", fields: { a: { type: "string" } } }), /id/);
	assert.throws(() => defineContentType({ id: "album", label: "x", fields: {} }), /至少需要/);
});

test("动效预设参数越界直接拒绝", () => {
	assert.throws(
		() => defineMotionPreset({ id: "bad", durationMs: 0, easing: "linear", intensity: 1 }),
		/durationMs/,
	);
	assert.throws(
		() => defineMotionPreset({ id: "bad", durationMs: 200, easing: "linear", intensity: 2 }),
		/intensity/,
	);
});
