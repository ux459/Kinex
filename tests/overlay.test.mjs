import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import {
	normalisePath,
	resolvePaths,
} from "../packages/astro-driver/integration/resolve/paths.ts";
import { buildOverrideRegistry } from "../packages/astro-driver/integration/resolve/registry.ts";
import { kinexOverlay } from "../packages/astro-driver/integration/vite/overlay.ts";

const write = (file, contents) => {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, contents);
};

test("theme and config overlays resolve consistently in Vite client and SSR", async () => {
	const repoRoot = mkdtempSync(join(tmpdir(), "kinex-overlay-theme-"));
	const projectRoot = mkdtempSync(join(tmpdir(), "kinex-overlay-project-"));
	let server;

	try {
		write(join(repoRoot, "package.json"), '{ "name": "kinex" }\n');
		write(join(repoRoot, "themes/kinex/theme.json"), "{}\n");
		write(join(projectRoot, "package.json"), '{ "name": "consumer" }\n');
		const packageSrc = join(repoRoot, "themes/kinex");
		write(join(repoRoot, "packages/astro-driver/integration/index.ts"), "export {};\n");
		write(
			join(packageSrc, "core-config/siteConfig.ts"),
			'export const siteConfig = { lang: "en" };\n',
		);
		write(
			join(packageSrc, "core-config/translation.ts"),
			'import { siteConfig } from "./siteConfig.ts";\n' +
				"export const lang = siteConfig.lang;\n",
		);
		write(join(packageSrc, "core-styles/shared.styl"), ".shared\n  color: red\n");
		const packageComponent = join(
			packageSrc,
			"ui-atom-text-field/TextField.svelte",
		);
		write(
			packageComponent,
			'<div class="package-field"></div>\n<style lang="stylus">\n.package-field\n  color: blue\n</style>\n',
		);
		const packageAnimeCard = join(
			packageSrc,
			"ui-molecule-anime-card/AnimeCard.astro",
		);
		write(packageAnimeCard, "<article>package card</article>\n");

		const userConfig = join(projectRoot, "config/siteConfig.ts");
		write(userConfig, 'export const siteConfig = { lang: "zh_CN" };\n');
		const userComponent = join(
			projectRoot,
			"themes/kinex/ui-atom-text-field/TextField.svelte",
		);
		write(
			userComponent,
			'<div class="user-field"></div>\n' +
				'<style lang="stylus">\n@import "../core-styles/shared.styl"\n' +
				".user-field\n  color: green\n</style>\n",
		);
		const explicitUserComponent = join(
			projectRoot,
			"custom/AnimeCard.astro",
		);
		write(explicitUserComponent, "<article>user card</article>\n");
		const importer = join(
			packageSrc,
			"feature-friends/FriendSection.svelte",
		);
		write(
			importer,
			'import TextField from "@kinex/theme/ui-atom-text-field/TextField.svelte";\n' +
				'import { lang } from "@kinex/theme/core-config/translation.ts";\n' +
				"export { TextField, lang };\n",
		);

		const paths = resolvePaths(
			{},
			pathToFileURL(`${projectRoot}/`),
			pathToFileURL(join(repoRoot, "packages/astro-driver/integration/index.ts")).href,
		);
		const registryRef = buildOverrideRegistry(paths);
		const explicitComponentOverlay = kinexOverlay({
			paths,
			components: {
				"ui-molecule-anime-card/AnimeCard": "custom/AnimeCard.astro",
			},
			registryRef,
		});
		const resolvedExplicitComponent =
			await explicitComponentOverlay.resolveId.call({}, packageAnimeCard);
		assert.equal(
			normalisePath(resolvedExplicitComponent ?? ""),
			normalisePath(explicitUserComponent),
		);

		const overlay = kinexOverlay({ paths, registryRef });
		server = await createServer({
			configFile: false,
			root: projectRoot,
			logLevel: "silent",
			plugins: [overlay],
			resolve: {
				alias: [
					{
						find: /^@kinex\/theme\//,
						replacement: `${packageSrc}/`,
					},
				],
			},
			server: { middlewareMode: true },
			appType: "custom",
		});

		for (const environmentName of ["client", "ssr"]) {
			const container = server.environments[environmentName].pluginContainer;
			const options = { ssr: environmentName === "ssr" };
			const resolvedComponent = await container.resolveId(
				"@kinex/theme/ui-atom-text-field/TextField.svelte",
				importer,
				options,
			);
			assert.equal(
				normalisePath(resolvedComponent?.id ?? ""),
				normalisePath(userComponent),
				environmentName,
			);

			const resolvedTranslation = await container.resolveId(
				"@kinex/theme/core-config/translation.ts",
				importer,
				options,
			);
			assert.equal(
				normalisePath(resolvedTranslation?.id ?? ""),
				normalisePath(join(packageSrc, "core-config/translation.ts")),
				environmentName,
			);
			const resolvedConfig = await container.resolveId(
				"./siteConfig.ts",
				resolvedTranslation.id,
				options,
			);
			assert.equal(
				normalisePath(resolvedConfig?.id ?? ""),
				normalisePath(userConfig),
				environmentName,
			);
		}

		// The load hook must canonicalize a user override's relative Stylus
		// import to the package's stylesheet when the user did not mirror it.
		const loadedOverride = await overlay.load.call({}, userComponent);
		assert.ok(
			loadedOverride?.code.includes(
				normalisePath(join(packageSrc, "core-styles/shared.styl")),
			),
		);
	} finally {
		if (server) await server.close();
		rmSync(repoRoot, { recursive: true, force: true });
		rmSync(projectRoot, { recursive: true, force: true });
	}
});
