import type I18nKey from "./i18nKey.ts";

/** Shape shared by every locale dictionary and by `i18n()`. */
export type Translation = {
	[K in I18nKey]: string;
};
