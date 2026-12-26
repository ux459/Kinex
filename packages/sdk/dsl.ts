export interface PageRef {
	key: string;
	plugin: string;
	page: string;
}

export interface SlotRef {
	key: string;
	plugin: string;
	slot: string;
}

export interface SiteDefinition {
	plugins: string[];
	routes: Record<string, PageRef>;
	slots?: Record<string, SlotRef[]>;
	/** Namespace reserved for pages created in the admin UI. Plugin routes always win. */
	contentPages?: { prefix: string };
}

function parseRef(ref: string, kind: string): { plugin: string; name: string } {
	const index = ref.indexOf(":");
	if (index <= 0 || index === ref.length - 1) {
		throw new Error(`${kind} 引用必须形如 "plugin:name"，收到 "${ref}"`);
	}
	return { plugin: ref.slice(0, index), name: ref.slice(index + 1) };
}

export function page(ref: string): PageRef {
	const parsed = parseRef(ref, "page");
	return { key: ref, plugin: parsed.plugin, page: parsed.name };
}

export function slot(ref: string): SlotRef {
	const parsed = parseRef(ref, "slot");
	return { key: ref, plugin: parsed.plugin, slot: parsed.name };
}

export function defineSite(definition: SiteDefinition): SiteDefinition {
	for (const [route, ref] of Object.entries(definition.routes)) {
		if (!route.startsWith("/")) {
			throw new Error(`路由 "${route}" 必须以 / 开头`);
		}
		if (!ref || typeof ref.plugin !== "string" || typeof ref.page !== "string") {
			throw new Error(`路由 "${route}" 的页面引用无效`);
		}
	}
	const prefix = definition.contentPages?.prefix;
	if (prefix !== undefined) {
		if (!prefix.startsWith("/") || prefix === "/") {
			throw new Error(`contentPages.prefix 必须是 "/" 之外的具体前缀，收到 "${prefix}"`);
		}
		for (const route of Object.keys(definition.routes)) {
			if (route === prefix || route.startsWith(`${prefix}/`)) {
				throw new Error(`contentPages.prefix "${prefix}" 与插件路由 "${route}" 冲突（代码优先）`);
			}
		}
	}
	return definition;
}

export type ContentFieldType =
	| "string"
	| "number"
	| "boolean"
	| "date"
	| "json"
	| "media"
	| "reference";

export interface ContentField {
	type: ContentFieldType;
	required?: boolean;
	enum?: string[];
	default?: unknown;
	multiple?: boolean;
}

export interface ContentTypeDefinition {
	id: string;
	label: string;
	fields: Record<string, ContentField>;
	route?: string;
}

/**
 * Registers a content type owned by a plugin. Tables are generated from these
 * fields by `kinex db migrate`; plugins never create tables at runtime.
 */
export function defineContentType(definition: ContentTypeDefinition): ContentTypeDefinition {
	if (!/^[a-z][a-z0-9]*$/.test(definition.id)) {
		throw new Error(`内容类型 id "${definition.id}" 必须是小写字母开头的单词`);
	}
	if (Object.keys(definition.fields).length === 0) {
		throw new Error(`内容类型 "${definition.id}" 至少需要一个字段`);
	}
	if (definition.route !== undefined && !definition.route.startsWith("/")) {
		throw new Error(`内容类型 "${definition.id}" 的 route 必须以 / 开头`);
	}
	return definition;
}

export type ConfigFieldType = "string" | "number" | "boolean" | "json";

export interface ConfigField {
	type: ConfigFieldType;
	default?: unknown;
	enum?: Array<string | number | boolean>;
	group?: string;
}

export interface ConfigSchema {
	fields: Record<string, ConfigField>;
}

/** Config DSL stays on the basic subset: type / default / enum / group. */
const CONFIG_FIELD_KEYS = new Set(["type", "default", "enum", "group"]);
const CONFIG_FIELD_TYPES = new Set<ConfigFieldType>(["string", "number", "boolean", "json"]);

export function defineConfigSchema(schema: ConfigSchema): ConfigSchema {
	for (const [name, field] of Object.entries(schema.fields)) {
		if (!CONFIG_FIELD_TYPES.has(field.type)) {
			throw new Error(`配置字段 "${name}" 的 type "${field.type}" 不在基础子集内`);
		}
		for (const key of Object.keys(field)) {
			if (!CONFIG_FIELD_KEYS.has(key)) {
				throw new Error(`配置字段 "${name}" 使用了未支持的语义 "${key}"（当前仅 type/default/enum/group）`);
			}
		}
		if (field.enum !== undefined && !field.enum.includes(field.default as string)) {
			// enum 存在时不强制 default 命中，交给运行时校验，避免定义期误伤。
		}
	}
	return schema;
}

export interface MotionPreset {
	id: string;
	durationMs: number;
	easing: string;
	intensity: number;
}

export interface MotionSettings {
	enabled: boolean;
	intensity: number;
	durationMs: number;
	easing: string;
}

export const defaultMotionSettings: MotionSettings = {
	enabled: true,
	intensity: 1,
	durationMs: 320,
	easing: "cubic-bezier(0.2, 0, 0, 1)",
};

export function defineMotionPreset(preset: MotionPreset): MotionPreset {
	if (preset.durationMs <= 0) {
		throw new Error(`动效预设 "${preset.id}" 的 durationMs 必须为正数`);
	}
	if (preset.intensity < 0 || preset.intensity > 1) {
		throw new Error(`动效预设 "${preset.id}" 的 intensity 必须在 0..1 之间`);
	}
	return preset;
}
