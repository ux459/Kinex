/**
 * Public option types for the Kinex Astro integration (npm package mode).
 *
 * These types are re-exported from the package root so users get full
 * IntelliSense inside `astro.config.mjs`:
 *
 * ```ts
 * import kinex from "kinex";
 * export default defineConfig({ integrations: [kinex({ ... })] });
 * ```
 */

/** Where user-authored content and configuration live, relative to the project root. */
export interface KinexPaths {
	/**
	 * Root directory holding user config + content.
	 * @default "kinex"
	 */
	root?: string;
	/**
	 * Config directory, relative to the project root.
	 * @default "config"
	 */
	config?: string;
	/**
	 * Data modules directory (friends / projects / skills / ...), relative to project root.
	 * @default "data"
	 */
	data?: string;
	/**
	 * Content directory holding `posts/`, `moments/`, `spec/`.
	 * @default "content"
	 */
	content?: string;
	/**
	 * Plugin scripts directory, relative to the project root. Every script
	 * directly inside it is loaded when Astro starts.
	 * @default "kinex/scripts"
	 */
	scripts?: string;
	/** Assets directory, relative to the project root. @default "assets" */
	assets?: string;
}

/** Theme directory containing `theme.json` and the plugin collection. */
export interface KinexThemeOptions {
	/** Project-relative (or absolute) theme directory. @default "themes/kinex" */
	theme?: string;
}

export interface KinexFontOptions {
	/**
	 * Run the build-time font subsetting pipeline. When enabled, subset
	 * `.woff2` files are emitted into `<root>/.kinex/fonts/`.
	 *
	 * Defaults to `command === "build"`, so `astro dev` serves the full font
	 * files and only `astro build` pays for the charset scan and the
	 * `subset-font` run. This is *combined* with
	 * `fontConfig.subsetting.enable`, not a fallback for it: both must hold, so
	 * setting `enable: true` on its own still leaves dev unsubsetted.
	 */
	subset?: boolean;
	/**
	 * Extra characters to always keep in the subset (e.g. glyphs only produced
	 * at runtime by client-side scripts).
	 */
	extraCharacters?: string;
}

export interface KinexOptions {
	/** Directory layout overrides. */
	paths?: KinexPaths;
	/** Theme directory containing `theme.json` and plugins. @default "themes/kinex" */
	theme?: string;

	/**
	 * Component override map. Keys are package-relative component paths without
	 * extension (e.g. `"atoms/blog/PostCard"`), values are project-relative paths.
	 *
	 * Anything placed in `src/components/**` or `src/layouts/**` of the user's
	 * project that mirrors the package structure is picked up automatically,
	 * so this map is only needed for non-mirrored locations.
	 */
	components?: Record<string, string>;

	/** Font pipeline tuning. */
	fonts?: KinexFontOptions;

	/**
	 * Generate the Pagefind search index after `astro build`.
	 * @default true
	 */
	pagefind?: boolean;

	/**
	 * Register the bundled Astro integrations (svelte, mdx, sitemap, swup,
	 * expressive-code). Disable only if you register them yourself.
	 * @default true
	 */
	bundledIntegrations?: boolean;

	/**
	 * Inject the theme's page routes. Disable to supply your own `src/pages/`.
	 * @default true
	 */
	injectRoutes?: boolean;

	/**
	 * Route patterns to skip when injecting, e.g. `["/anime", "/devices"]`.
	 * Useful to drop pages whose data you do not maintain.
	 */
	excludeRoutes?: string[];
}

export interface ResolvedKinexPaths {
	/** Absolute path to the user's project root. */
	projectRoot: string;
	/** Absolute path to the installed theme package root (or repo root in source mode). */
	packageRoot: string;
	/** Absolute path to the theme directory containing `theme.json` and plugins. */
	themeRoot: string;
	/** Project-owned theme directory that may override installed plugins. */
	userThemeRoot: string;
	/** Absolute path to the configuration directory. */
	configDir: string;
	/** Absolute path to the data-module directory. */
	dataDir: string;
	/** Absolute path to the content directory. */
	contentDir: string;
	/** Absolute path to the assets directory. */
	assetsDir: string;
	/** Absolute path to the user plugin scripts directory. */
	scriptsDir: string;
	/** Absolute path to the managed cache dir (`<root>/.kinex`). */
	cacheDir: string;
	/** True when the integration runs from the theme's own repository checkout. */
	isThemeRepo: boolean;
}
