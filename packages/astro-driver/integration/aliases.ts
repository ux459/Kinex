/** Single theme source alias: `@kinex/theme/<plugin>/...` -> `<themeRoot>/<plugin>/...`. */
export const THEME_ALIAS_NAMESPACE = "@kinex/theme";

/** Compatibility export: no legacy aliases remain. */
export const THEME_ALIASES: readonly (readonly [string, string])[] = [];
export const ALIAS_NAMESPACES: string[] = [];

/** Escape a prefix for use inside a RegExp. */
export function aliasPattern(prefix: string): string {
	return prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
