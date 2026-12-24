import assert from "node:assert/strict";
import test from "node:test";
import { ConfigBus } from "../src/config-bus.ts";
import { createDbHandle } from "../src/connection.ts";
import { runMigrations } from "../src/migrate.ts";
import { MysqlConfigStore } from "../src/mysql-config-store.ts";
import {
	DEFAULT_TENANT_ID,
	readConfigVersion,
	resolveTenant,
	seedDefaultTenant,
	setConfig,
} from "../src/seed.ts";

const url = process.env.KINEX_TEST_DATABASE_URL;

test("MySQL：迁移、种子、版本递增与 Drizzle 读取", { skip: !url }, async () => {
	const handle = createDbHandle(url);
	try {
		await runMigrations(handle.pool);
		await seedDefaultTenant(handle.pool);

		const resolved = await resolveTenant(handle.pool, "default");
		assert.equal(resolved?.id, DEFAULT_TENANT_ID);

		const before = await readConfigVersion(handle.pool, DEFAULT_TENANT_ID);
		const value = `Kinex IT ${Date.now()}`;
		await setConfig(handle.pool, DEFAULT_TENANT_ID, "site.title", value);
		const after = await readConfigVersion(handle.pool, DEFAULT_TENANT_ID);
		assert.equal(after, before + 1);

		const bus = new ConfigBus(
			{ fields: { "site.title": { type: "string" } } },
			new MysqlConfigStore(handle.db),
		);
		assert.equal(await bus.get<string>(DEFAULT_TENANT_ID, "site.title"), value);
	} finally {
		await handle.close();
	}
});

test("MySQL：未知租户返回 null", { skip: !url }, async () => {
	const handle = createDbHandle(url);
	try {
		assert.equal(await resolveTenant(handle.pool, "no-such-tenant"), null);
	} finally {
		await handle.close();
	}
});
