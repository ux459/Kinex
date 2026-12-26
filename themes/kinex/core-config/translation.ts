// 循环依赖规避：navBarConfig 等配置消费 i18n，本模块只允许从具体文件导入 siteConfig 与 i18nConfig，
// 禁止走 @/config barrel（见 themes/kinex/core-config/README.md）
import { i18nConfig } from "@kinex/theme/core-config/i18nConfig.ts";
import { siteConfig } from "@kinex/theme/core-config/siteConfig.ts";
import {
	getActiveTranslation,
	getFallbackTranslation,
} from "./active-locale.ts";
import type I18nKey from "@kinex/theme/core-i18n/i18nKey.ts";
import type { Translation } from "@kinex/theme/core-i18n/translation-types.ts";
export type { Translation };

export function i18n(key: I18nKey): string {
	const lang = (siteConfig.lang || "en").toLowerCase();

	// 1. 查找用户自定义 i18n 覆盖域（支持原大小写及小写匹配，如 zh_CN / zh_cn）
	if (i18nConfig && typeof i18nConfig === "object") {
		const langOverrides =
			i18nConfig[lang] ??
			Object.entries(i18nConfig).find(([k]) => k.toLowerCase() === lang)?.[1];

		if (langOverrides && typeof langOverrides === "object") {
			const customVal = langOverrides[key];
			if (typeof customVal === "string") {
				return customVal;
			}
		}
	}

	// 2. 回退到内置词典（构建时只打包站点语言那一份，见 active-locale.ts）
	return getActiveTranslation()[key] ?? getFallbackTranslation(key);
}
