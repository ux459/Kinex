import { readFileSync } from "node:fs";
import path from "node:path";
import type { GraphIssue } from "../../runtime/src/graph.ts";

interface PackageJson {
	scripts?: Record<string, string>;
}

/**
 * Second gate against direct Astro builds: any package script that shells out to
 * `astro build` is reported, because the build pipeline must be owned by Kinex.
 */
export function scanDirectAstroBuilds(rootDir: string): GraphIssue[] {
	const packagePath = path.join(rootDir, "package.json");
	let pkg: PackageJson;
	try {
		pkg = JSON.parse(readFileSync(packagePath, "utf8")) as PackageJson;
	} catch {
		return [{ code: "package-unreadable", message: `无法读取 ${packagePath}` }];
	}

	const issues: GraphIssue[] = [];
	for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
		if (/(^|[\s&|;])astro\s+build\b/.test(command)) {
			issues.push({
				code: "direct-astro-build",
				message: `脚本 "${name}" 直接调用了 astro build：必须改为 kinex build`,
			});
		}
	}
	return issues;
}
