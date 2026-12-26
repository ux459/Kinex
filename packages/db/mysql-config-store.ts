import { eq } from "drizzle-orm";
import type { ConfigSnapshot, ConfigStore } from "./config-bus.ts";
import type { DbHandle } from "./connection.ts";
import { siteConfig } from "./drizzle-schema.ts";

/** Tenant-scoped config store backed by MySQL through Drizzle. */
export class MysqlConfigStore implements ConfigStore {
	private readonly db: DbHandle["db"];

	constructor(db: DbHandle["db"]) {
		this.db = db;
	}

	async load(tenantId: string): Promise<ConfigSnapshot> {
		const rows = await this.db
			.select({
				key: siteConfig.configKey,
				value: siteConfig.value,
				version: siteConfig.version,
			})
			.from(siteConfig)
			.where(eq(siteConfig.tenantId, tenantId));

		const values: Record<string, unknown> = {};
		let version = 0;
		for (const row of rows) {
			values[row.key] = row.value;
			if (row.version > version) version = row.version;
		}

		return { values, version };
	}
}
