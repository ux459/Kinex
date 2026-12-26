import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { zh_CN } from "@kinex/theme/core-i18n/languages/zh_CN.ts";
import { LOCALE_NAMES, resolveLocaleName } from "@kinex/theme/core-i18n/locale-aliases.ts";
import { kinexActiveLocale } from "../packages/astro-driver/integration/vite/active-locale.ts";

const themeRoot = fileURLToPath(new URL("../themes/kinex", import.meta.url));

describe("resolveLocaleName", () => {
	it("maps configured languages and regional aliases, ignoring case", () => {
		assert.equal(resolveLocaleName("zh_CN"), "zh_CN");
		assert.equal(resolveLocaleName("zh_cn"), "zh_CN");
		assert.equal(resolveLocaleName("ZH_TW"), "zh_TW");
		assert.equal(resolveLocaleName("en_GB"), "en");
		assert.equal(resolveLocaleName("ja_JP"), "ja");
	});

	it("falls back to English for an unknown or missing language", () => {
		assert.equal(resolveLocaleName("fr"), "en");
		assert.equal(resolveLocaleName(""), "en");
		assert.equal(resolveLocaleName(undefined), "en");
	});
});

describe("locale modules", () => {
	// The build imports `./languages/<name>.ts` and its export `<name>`.
	it("exist under the name the build imports them by", () => {
		for (const name of LOCALE_NAMES) {
			const file = join(themeRoot, "core-i18n", "languages", `${name}.ts`);
			assert.ok(existsSync(file), `${name}.ts is missing`);
			assert.match(
				readFileSync(file, "utf8"),
				new RegExp(`^export const ${name}: Translation = \\{`, "m"),
			);
		}
	});
});

describe("kinexActiveLocale", () => {
	const plugin = kinexActiveLocale({ themeRoot }, "zh_cn");
	const target = join(themeRoot, "core-config", "active-locale.ts");

	it("only applies to builds", () => {
		assert.equal(plugin.apply, "build");
	});

	it("replaces active-locale.ts with the configured language alone", () => {
		const code = plugin.load(target);
		assert.match(code, /import \{ zh_CN \} from "@kinex\/theme\/core-i18n\/languages\/zh_CN\.ts";/);
		assert.match(code, /export function getActiveTranslation\(\)/);
		assert.doesNotMatch(code, /languages\/en\.ts/);
		// Windows ids use backslashes; Vite may append a query.
		assert.equal(plugin.load(`${target.replaceAll("/", "\\")}?v=1`), code);
	});

	it("leaves every other module alone", () => {
		assert.equal(plugin.load(join(themeRoot, "core-i18n", "translation.ts")), null);
		assert.equal(plugin.load(join(themeRoot, "core-i18n", "locales.ts")), null);
	});

	it("includes only missing English entries in a non-English build", () => {
		const home = zh_CN.home;
		try {
			delete zh_CN.home;
			const code = kinexActiveLocale({ themeRoot }, "zh_CN").load(
				target,
			);
			assert.match(code, /const fallback = \{"home":"Home"\}/);
			assert.doesNotMatch(code, /core-i18n\/languages\/en\.ts/);
		} finally {
			zh_CN.home = home;
		}
	});

	it("falls back to English for an unknown language", () => {
		for (const lang of ["fr", "constructor", "__proto__"]) {
			assert.equal(resolveLocaleName(lang), "en");
			const code = kinexActiveLocale({ themeRoot }, lang).load(target);
			assert.match(code, /import \{ en \} from "@kinex\/theme\/core-i18n\/languages\/en\.ts";/);
		}
	});
});
