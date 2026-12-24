import type { MotionPreset, MotionSettings } from "./dsl.ts";

export interface Logger {
	debug(message: string, fields?: Record<string, unknown>): void;
	info(message: string, fields?: Record<string, unknown>): void;
	warn(message: string, fields?: Record<string, unknown>): void;
	error(message: string, fields?: Record<string, unknown>): void;
}

/** Tenant-scoped config reader. Values live in MySQL; keys come from plugin config schemas. */
export interface ConfigReader {
	get<T = unknown>(key: string): Promise<T | undefined>;
	all(): Promise<Record<string, unknown>>;
}

/** Tenant-scoped database handle. Every query is forced through tenant_id by the runtime. */
export interface TenantDb {
	readonly tenantId: string;
	readonly dialect: "mysql";
}

export interface I18n {
	t(key: string, params?: Record<string, string | number>): string;
	readonly locale: string;
}

export interface MotionRegistry {
	registerPreset(preset: MotionPreset): void;
	settings(): MotionSettings;
}

export interface SecretsReader {
	get(key: string): Promise<string | undefined>;
}

export interface TenantContext {
	readonly kind: "tenant";
	readonly tenantId: string;
	readonly config: ConfigReader;
	readonly db: TenantDb;
	readonly i18n: I18n;
	readonly motion: MotionRegistry;
	readonly secrets: SecretsReader;
	readonly logger: Logger;
}

export interface SingletonContext {
	readonly kind: "singleton";
	tenants(): readonly string[];
	forTenant(tenantId: string): TenantContext;
	readonly logger: Logger;
}

/** Subset available to worker-isolated (remote) plugins. No rendering, no build hooks. */
export interface WorkerContext {
	readonly kind: "worker";
	readonly pluginId: string;
	readonly logger: Logger;
}

export type PluginContext = TenantContext | SingletonContext;
