import { randomUUID } from "node:crypto";
import type { Pool } from "mysql2/promise";

export const DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001";
export const DEFAULT_TENANT_SLUG = "default";

export async function seedDefaultTenant(pool: Pool): Promise<void> {
	await pool.execute(
		`INSERT INTO tenant (id, slug, name) VALUES (?, ?, ?)
		 ON DUPLICATE KEY UPDATE name = VALUES(name)`,
		[DEFAULT_TENANT_ID, DEFAULT_TENANT_SLUG, "Kinex"],
	);

	await setConfig(pool, DEFAULT_TENANT_ID, "site.title", "Kinex");
	await setConfig(pool, DEFAULT_TENANT_ID, "site.lang", "zh_CN");
	await setConfig(pool, DEFAULT_TENANT_ID, "motion.enabled", true);
	await setConfig(pool, DEFAULT_TENANT_ID, "motion.durationMs", 320);
	await setConfig(pool, DEFAULT_TENANT_ID, "motion.easing", "cubic-bezier(0.2, 0, 0, 1)");
	await setConfig(pool, DEFAULT_TENANT_ID, "motion.intensity", 1);
	await pool.execute("DELETE FROM site_config WHERE tenant_id = ? AND config_key = 'site.locale'", [
		DEFAULT_TENANT_ID,
	]);
}

export async function setConfig(
	pool: Pool,
	tenantId: string,
	key: string,
	value: unknown,
): Promise<void> {
	await pool.execute(
		`INSERT INTO site_config (id, tenant_id, config_key, value, version)
		 VALUES (?, ?, ?, ?, 1)
		 ON DUPLICATE KEY UPDATE value = VALUES(value), version = version + 1, updated_at = CURRENT_TIMESTAMP`,
		[randomUUID(), tenantId, key, JSON.stringify(value)],
	);
}

export async function resolveTenant(
	pool: Pool,
	idOrSlug: string,
): Promise<{ id: string; slug: string } | null> {
	const [rows] = await pool.query<Array<{ id: string; slug: string }>>(
		"SELECT id, slug FROM tenant WHERE id = ? OR slug = ? LIMIT 1",
		[idOrSlug, idOrSlug],
	);
	const first = rows[0];
	return first ? { id: first.id, slug: first.slug } : null;
}

export async function readConfigVersion(pool: Pool, tenantId: string): Promise<number> {
	const [rows] = await pool.query<Array<{ version: number | null }>>(
		"SELECT COALESCE(MAX(version), 0) AS version FROM site_config WHERE tenant_id = ?",
		[tenantId],
	);
	const first = rows[0];
	return first?.version ?? 0;
}

export async function listConfig(
	pool: Pool,
	tenantId: string,
): Promise<Array<{ key: string; value: unknown; version: number }>> {
	const [rows] = await pool.query<Array<{ config_key: string; value: unknown; version: number }>>(
		"SELECT config_key, value, version FROM site_config WHERE tenant_id = ? ORDER BY config_key",
		[tenantId],
	);
	return rows.map((row) => ({ key: row.config_key, value: row.value, version: row.version }));
}
