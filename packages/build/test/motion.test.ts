import assert from "node:assert/strict";
import test from "node:test";
import { renderMotionCss } from "../src/motion.ts";

test("动效令牌渲染为 CSS 变量", () => {
	const css = renderMotionCss({ enabled: true, durationMs: 240, easing: "linear", intensity: 0.6 });
	assert.match(css, /--kinex-motion-duration: 240ms/);
	assert.match(css, /--kinex-motion-easing: linear/);
	assert.match(css, /--kinex-motion-intensity: 0.6/);
	assert.match(css, /prefers-reduced-motion/);
});

test("关闭动效时时长归零", () => {
	const css = renderMotionCss({ enabled: false, durationMs: 240, easing: "linear", intensity: 1 });
	assert.match(css, /--kinex-motion-duration: 0ms/);
	assert.match(css, /--kinex-motion-intensity: 0/);
});
