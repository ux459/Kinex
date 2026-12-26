import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath as nodeFileURLToPath } from "node:url";
import type { KinexOptions, ResolvedKinexPaths } from "../types.ts";

/** Convert a file URL to a native filesystem path. */
export function fileSystemPathFromUrl(
	url: string | URL,
	options?: { windows?: boolean },
): string {
	return nodeFileURLToPath(url, options);
}

/** Cache/scratch directory created inside the user's project. */
export const CACHE_DIR_NAME = ".kinex";

/**
 * Locate the theme package root: the nearest ancestor carrying both
 * `package.json` and `themes/kinex`. This avoids mistaking the driver package
 * itself (`packages/astro-driver`) for the theme package.
 */
export function findPackageRoot(fromUrl: string): string {
	let dir = resolve(fileSystemPathFromUrl(fromUrl), "..");
	let packageCandidate: string | undefined;
	for (let depth = 0; depth < 12; depth += 1) {
		if (existsSync(join(dir, "themes", "kinex"))) return dir;
		if (!packageCandidate && existsSync(join(dir, "package.json"))) {
			packageCandidate = dir;
		}
		const parent = resolve(dir, "..");
		if (parent === dir) break;
		dir = parent;
	}
	return packageCandidate ?? resolve(fileSystemPathFromUrl(fromUrl), "..");
}

export function detectThemeRepo(projectRoot: string, packageRoot: string): boolean {
	return (
		normalisePath(projectRoot).toLowerCase() ===
		normalisePath(packageRoot).toLowerCase()
	);
}

function toAbsolute(projectRoot: string, candidate: string): string {
	return isAbsolute(candidate) ? candidate : resolve(projectRoot, candidate);
}

/** Resolve every directory the integration needs. */
export function resolvePaths(
	options: KinexOptions,
	projectRootUrl: URL,
	moduleUrl: string,
): ResolvedKinexPaths {
	const projectRoot = fileSystemPathFromUrl(projectRootUrl);
	const packageRoot = findPackageRoot(moduleUrl);
	const isThemeRepo = detectThemeRepo(projectRoot, packageRoot);
	const userThemeRoot = join(projectRoot, "themes", "kinex");
	const requestedTheme = options.theme
		? toAbsolute(projectRoot, options.theme)
		: undefined;
	const themeRoot =
		requestedTheme && existsSync(join(requestedTheme, "theme.json"))
			? requestedTheme
			: isThemeRepo
				? userThemeRoot
				: join(packageRoot, "themes", "kinex");

	const rootBase = options.paths?.root
		? toAbsolute(projectRoot, options.paths.root)
		: projectRoot;
	const configDir = options.paths?.config
		? toAbsolute(projectRoot, options.paths.config)
		: join(rootBase, "config");
	const dataDir = options.paths?.data
		? toAbsolute(projectRoot, options.paths.data)
		: join(rootBase, "data");
	const contentDir = options.paths?.content
		? toAbsolute(projectRoot, options.paths.content)
		: join(rootBase, "content");
	const assetsDir = options.paths?.assets
		? toAbsolute(projectRoot, options.paths.assets)
		: join(rootBase, "assets");
	const scriptsDir = options.paths?.scripts
		? toAbsolute(projectRoot, options.paths.scripts)
		: options.paths?.root
			? join(rootBase, "scripts")
			: join(projectRoot, "kinex", "scripts");

	return {
		projectRoot,
		packageRoot,
		themeRoot,
		userThemeRoot,
		configDir,
		dataDir,
		contentDir,
		assetsDir,
		scriptsDir,
		cacheDir: join(projectRoot, CACHE_DIR_NAME),
		isThemeRepo,
	};
}

/** Normalise filesystem paths and Vite's `/@fs/` module IDs for comparisons. */
export function normalisePath(
	value: string,
	options: { caseInsensitive?: boolean } = {},
): string {
	const withoutFsPrefix = value.replace(/\\/g, "/").replace(/^\/@fs(?=\/)/, "");
	const withoutDriveRoot = withoutFsPrefix.replace(/^\/([a-z]:\/)/i, "$1");
	const trimmed = withoutDriveRoot.replace(/\/+$/, "");
	const caseInsensitive =
		options.caseInsensitive ?? process.platform === "win32";
	return caseInsensitive || /^[a-z]:(?:$|\/)/i.test(trimmed)
		? trimmed.toLowerCase()
		: trimmed;
}
