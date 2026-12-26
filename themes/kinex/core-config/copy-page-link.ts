import I18nKey from "@kinex/theme/core-i18n/i18nKey.ts";
import { i18n } from "@kinex/theme/core-config/translation.ts";
import { showSnackbar } from "./snackbar.ts";

/** Copy the current URL and keep link-button feedback consistent everywhere. */
export async function copyPageLink(): Promise<boolean> {
	if (typeof window === "undefined") return false;

	try {
		await navigator.clipboard.writeText(window.location.href);
		showSnackbar(i18n(I18nKey.copySuccess), {
			icon: "material-symbols:link-rounded",
		});
		return true;
	} catch {
		showSnackbar(i18n(I18nKey.copyFailed));
		return false;
	}
}
