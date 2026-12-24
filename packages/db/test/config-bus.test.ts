import assert from "node:assert/strict";
import test from "node:test";
import { ConfigBus } from "../src/config-bus.ts";
import { TenantStore } from "../src/tenant.ts";

test("TenantStore 按租户隔离读写", () => {
	const store = new TenantStore<{ id: string; title: string }>("post");
	store.put("t1", { id: "a", title: "A" });
	store.put("t2", { id: "b", title: "B" });

	assert.deepEqual(store.list("t1").map((row) => row.id), ["a"]);
	assert.deepEqual(store.list("t2").map((row) => row.id), ["b"]);
	assert.equal(store.get("t1", "b"), undefined);
	assert.equal(store.count("t1"), 1);
});

test("TenantStore 拒绝跨租户写入", () => {
	const store = new TenantStore<{ id: string }>("post");
	assert.throws(() => store.put("t1", { id: "a", tenantId: "t2" }), /tenantId/);
});

test("ConfigBus 合并默认值并按版本失效", async () => {
	let version = 1;
	let values: Record<string, unknown> = { "site.title": "Kinex" };
	const bus = new ConfigBus(
		{
			fields: {
				"site.title": { type: "string", default: "Untitled" },
				"site.locale": { type: "string", default: "zh-CN", enum: ["zh-CN", "en"] },
			},
		},
		{
			async load() {
				return { values, version };
			},
		},
	);

	assert.deepEqual(await bus.all("t1"), { "site.title": "Kinex", "site.locale": "zh-CN" });

	values = { "site.title": "Kinex Next", "site.locale": "en" };
	version = 2;
	assert.equal(await bus.get<string>("t1", "site.title"), "Kinex Next");

	values = { "site.locale": "fr" };
	version = 3;
	await assert.rejects(() => bus.all("t1"), /枚举/);
});

test("ConfigBus 的缓存按租户独立", async () => {
	const bus = new ConfigBus(
		{ fields: { name: { type: "string", default: "x" } } },
		{
			async load(tenantId) {
				return { values: { name: tenantId }, version: 1 };
			},
		},
	);

	assert.equal(await bus.get<string>("t1", "name"), "t1");
	assert.equal(await bus.get<string>("t2", "name"), "t2");
});
