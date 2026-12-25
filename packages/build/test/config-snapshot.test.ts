import assert from "node:assert/strict";
import test from "node:test";
import { buildOverrides } from "../src/config-snapshot.ts";

test("配置键按领域拆成嵌套覆盖对象", () => {
	const overrides = buildOverrides([
		{ key: "site.title", value: "Kinex" },
		{ key: "site.topAppBar.contentAlign", value: "left" },
		{ key: "motion.enabled", value: true },
	]);

	assert.deepEqual(overrides, {
		site: { title: "Kinex", topAppBar: { contentAlign: "left" } },
		motion: { enabled: true },
	});
});

test("没有领域的键被忽略", () => {
	assert.deepEqual(buildOverrides([{ key: "title", value: "x" }]), {});
});
