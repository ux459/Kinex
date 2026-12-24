import {
	defaultMotionSettings,
	type ConfigReader,
	type I18n,
	type Logger,
	type MotionPreset,
	type MotionRegistry,
	type SecretsReader,
	type SingletonContext,
	type TenantContext,
	type TenantDb,
} from "../../sdk/src/index.ts";
import { KinexPluginError } from "./errors.ts";

export interface RuntimeServices {
	logger: Logger;
	config?: ConfigReader;
	db?: TenantDb;
	i18n?: I18n;
	secrets?: SecretsReader;
	motion: MotionRegistry;
}

export function createLogger(prefix = "kinex"): Logger {
	const write = (level: string, message: string, fields?: Record<string, unknown>) => {
		const suffix = fields ? ` ${JSON.stringify(fields)}` : "";
		console[level === "debug" ? "debug" : level === "info" ? "info" : level === "warn" ? "warn" : "error"](
			`[${prefix}] ${message}${suffix}`,
		);
	};
	return {
		debug: (message, fields) => write("debug", message, fields),
		info: (message, fields) => write("info", message, fields),
		warn: (message, fields) => write("warn", message, fields),
		error: (message, fields) => write("error", message, fields),
	};
}

function unavailable<T>(capability: string): T {
	return new Proxy(
		{},
		{
			get() {
				throw new KinexPluginError(`能力 ${capability} 尚未接线（P1 数据层接入后可用）`, {
					code: "capability-unavailable",
				});
			},
		},
	) as T;
}

export function createMotionRegistry(presets: MotionPreset[]): MotionRegistry {
	const registry = new Map<string, MotionPreset>();
	for (const preset of presets) registry.set(preset.id, preset);
	return {
		registerPreset(preset) {
			registry.set(preset.id, preset);
		},
		settings() {
			return { ...defaultMotionSettings };
		},
	};
}

export function createServices(options: Partial<RuntimeServices> = {}): RuntimeServices {
	return {
		logger: options.logger ?? createLogger(),
		config: options.config,
		db: options.db,
		i18n: options.i18n,
		secrets: options.secrets,
		motion: options.motion ?? createMotionRegistry([]),
	};
}

export function makeTenantContext(tenantId: string, services: RuntimeServices): TenantContext {
	return {
		kind: "tenant",
		tenantId,
		config: services.config ?? unavailable<ConfigReader>("config"),
		db: services.db ?? unavailable<TenantDb>("db"),
		i18n: services.i18n ?? unavailable<I18n>("i18n"),
		secrets: services.secrets ?? unavailable<SecretsReader>("secrets"),
		motion: services.motion,
		logger: services.logger,
	};
}

export function makeSingletonContext(
	tenants: readonly string[],
	services: RuntimeServices,
): SingletonContext {
	return {
		kind: "singleton",
		tenants: () => tenants,
		forTenant(tenantId: string) {
			if (!tenants.includes(tenantId)) {
				throw new KinexPluginError(`未知租户 "${tenantId}"`, {
					code: "scope-violation",
					tenantId,
				});
			}
			return makeTenantContext(tenantId, services);
		},
		logger: services.logger,
	};
}
