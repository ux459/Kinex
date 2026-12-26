/**
 * Every built-in locale, by name.
 *
 * Importing this module pulls in all ten dictionaries (about 155 KB of
 * client JavaScript), so nothing on the path to `i18n()` may import it
 * directly: that path goes through `active-locale.ts`, which a production
 * build narrows to the one configured language.
 */
import { en } from "@kinex/theme/core-i18n/languages/en.ts";
import { es } from "@kinex/theme/core-i18n/languages/es.ts";
import { id } from "@kinex/theme/core-i18n/languages/id.ts";
import { ja } from "@kinex/theme/core-i18n/languages/ja.ts";
import { ko } from "@kinex/theme/core-i18n/languages/ko.ts";
import { th } from "@kinex/theme/core-i18n/languages/th.ts";
import { tr } from "@kinex/theme/core-i18n/languages/tr.ts";
import { vi } from "@kinex/theme/core-i18n/languages/vi.ts";
import { zh_CN } from "@kinex/theme/core-i18n/languages/zh_CN.ts";
import { zh_TW } from "@kinex/theme/core-i18n/languages/zh_TW.ts";
import { type LocaleName, resolveLocaleName } from "@kinex/theme/core-i18n/locale-aliases.ts";
import type { Translation } from "./translation.ts";

const locales: Record<LocaleName, Translation> = {
	en,
	es,
	id,
	ja,
	ko,
	th,
	tr,
	vi,
	zh_CN,
	zh_TW,
};

export function getTranslation(lang: string): Translation {
	return locales[resolveLocaleName(lang)];
}
