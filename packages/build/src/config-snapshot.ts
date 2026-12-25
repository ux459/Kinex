import { writeFileSync } from "node:fs";
import type { Pool } from "mysql2/promise";
import { resolveTenant } from "../../db/src/seed.ts";

export interface ConfigRow {
	key: string;
	value: unknown;
}

/**
 * `site.title` -> { site: { title } }. Domain names map to the `withUserConfig()`
 * domain of each config module, so the generated file merges exactly like a
 * content-repo overlay.
 */
export function buildOverrides(rows: ConfigRow[]): Record<string, unknown> {
	const overrides: Record<string, unknown> = {};

	for (const row of rows) {
		const [domain, ...rest] = row.key.split(".");
		if (!domain || rest.length === 0) continue;

		const bucket = (overrides[domain] ??= {}) as Record<string, unknown>;
		let cursor = bucket;
		for (const part of rest.slice(0, -1)) {
			cursor = (cursor[part] ??= {}) as Record<string, unknown>;
		}
		cursor[rest[rest.length - 1] as string] = row.value;
	}

	return overrides;
}

export interface SnapshotResult {
	domains: number;
	keys: number;
	file: string;
}

export async function writeConfigSnapshot(
	pool: Pool,
	tenantIdOrSlug: string,
	filePath: string,
): Promise<SnapshotResult> {
	const tenant = await resolveTenant(pool, tenantIdOrSlug);
	if (!tenant) {
		throw new Error(`配置快照失败：未知租户 ${tenantIdOrSlug}`);
	}

	const [rows] = await pool.query<Array<{ config_key: string; value: unknown }>>(
		"SELECT config_key, value FROM site_config WHERE tenant_id = ? ORDER BY config_key",
		[tenant.id],
	);

	const overrides = buildOverrides(
		rows.map((row) => ({ key: row.config_key, value: row.value })),
	);

	const content = `/**
 * 用户配置覆盖层（由 kinex build 从 MySQL 生成，请勿手工编辑）。
 * 数据源：site_config，租户 ${tenant.slug}。
 */

/** 领域名 -> 该领域的用户覆盖值。 */
export const userConfigOverrides: Readonly<Record<string, unknown>> = ${JSON.stringify(overrides, null, "\t")};

/** 本次生成消费的数据源，用于溯源。 */
export const userConfigSources: readonly string[] = ["mysql:site_config"];
`;

	writeFileSync(filePath, content);

	return {
		domains: Object.keys(overrides).length,
		keys: rows.length,
		file: filePath,
	};
}
