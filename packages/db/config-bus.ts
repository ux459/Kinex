export interface ConfigFieldLike {
	type: "string" | "number" | "boolean" | "json";
	default?: unknown;
	enum?: Array<string | number | boolean>;
}

export interface ConfigSchemaLike {
	fields: Record<string, ConfigFieldLike>;
}

export interface ConfigSnapshot {
	values: Record<string, unknown>;
	version: number;
}

export interface ConfigStore {
	load(tenantId: string): Promise<ConfigSnapshot>;
}

interface CacheEntry {
	version: number;
	values: Record<string, unknown>;
}

/**
 * Config bus: MySQL is the source of truth, defaults come from plugin schemas.
 * The version stamp lets service mode invalidate without a rebuild.
 */
export class ConfigBus {
	private schema: ConfigSchemaLike;
	private store: ConfigStore;
	private cache = new Map<string, CacheEntry>();

	constructor(schema: ConfigSchemaLike, store: ConfigStore) {
		this.schema = schema;
		this.store = store;
	}

	async all(tenantId: string): Promise<Record<string, unknown>> {
		const snapshot = await this.store.load(tenantId);
		const cached = this.cache.get(tenantId);
		if (cached && cached.version === snapshot.version) {
			return { ...cached.values };
		}

		const values: Record<string, unknown> = {};
		for (const [key, field] of Object.entries(this.schema.fields)) {
			const value = snapshot.values[key] ?? field.default;
			if (value === undefined) continue;
			if (field.enum && !field.enum.includes(value as string | number | boolean)) {
				throw new Error(`配置 ${tenantId}.${key} 的值 ${String(value)} 不在枚举范围内`);
			}
			values[key] = value;
		}

		this.cache.set(tenantId, { version: snapshot.version, values });
		return { ...values };
	}

	async get<T = unknown>(tenantId: string, key: string): Promise<T | undefined> {
		const values = await this.all(tenantId);
		return values[key] as T | undefined;
	}

	invalidate(tenantId?: string): void {
		if (tenantId === undefined) {
			this.cache.clear();
			return;
		}
		this.cache.delete(tenantId);
	}
}
