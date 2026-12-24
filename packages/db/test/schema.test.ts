import assert from "node:assert/strict";
import test from "node:test";
import { assertTenantColumns, schemaSql, tables, toCreateTableSql } from "../src/schema.ts";

test("每张租户表都带 tenant_id 且索引以 tenant_id 开头", () => {
	assert.deepEqual(assertTenantColumns(), []);
});

test("核心表齐全", () => {
	const names = new Set(tables.map((table) => table.name));
	for (const required of ["tenant", "site_config", "post", "page", "build_job", "user", "session"]) {
		assert.ok(names.has(required), `缺少表 ${required}`);
	}
});

test("DDL 生成包含外键与唯一索引", () => {
	const post = tables.find((table) => table.name === "post");
	assert.ok(post);
	const sql = toCreateTableSql(post);
	assert.match(sql, /CREATE TABLE IF NOT EXISTS `post`/);
	assert.match(sql, /`tenant_id` char\(36\) NOT NULL REFERENCES `tenant`\(`id`\) ON DELETE CASCADE/);
	assert.match(sql, /UNIQUE KEY `post_slug_unique` \(`tenant_id`, `slug`\)/);
});

test("整库 DDL 覆盖所有表", () => {
	const sql = schemaSql();
	for (const table of tables) {
		assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS \`${table.name}\``));
	}
});
