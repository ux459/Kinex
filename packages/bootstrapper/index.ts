import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * The only non-plugin piece of Kinex. Its entire contract is:
 *   1. read `kinex.boot.ts`
 *   2. import the runtime it names
 *   3. call `start({ rootDir, pluginPaths })`
 * Everything else — loader, registry, DB, Astro driver, admin — is a plugin.
 */
export interface BootManifest {
	runtime: string;
	plugins: string[];
}

export function validateBootManifest(value: unknown): BootManifest {
	if (typeof value !== "object" || value === null) {
		throw new Error("kinex.boot.ts 必须默认导出一个对象");
	}
	const manifest = value as Partial<BootManifest>;
	if (typeof manifest.runtime !== "string" || manifest.runtime.length === 0) {
		throw new Error("kinex.boot.ts 缺少 runtime 字段（指向运行时入口）");
	}
	if (!Array.isArray(manifest.plugins) || manifest.plugins.some((item) => typeof item !== "string")) {
		throw new Error("kinex.boot.ts 的 plugins 必须是字符串路径数组");
	}
	return { runtime: manifest.runtime, plugins: manifest.plugins };
}

export async function boot(rootDir: string = process.cwd(), passThrough: Record<string, unknown> = {}): Promise<unknown> {
	const manifestPath = path.join(rootDir, "kinex.boot.ts");
	if (!existsSync(manifestPath)) {
		throw new Error(`未找到 ${manifestPath}：Kinex 只能通过引导清单启动`);
	}

	const manifest = validateBootManifest((await import(pathToFileURL(manifestPath).href)).default);
	const runtimeEntry = path.resolve(rootDir, manifest.runtime);
	if (!existsSync(runtimeEntry)) {
		throw new Error(`kinex.boot.ts 指向的运行时不存在：${manifest.runtime}`);
	}

	const runtimeModule = (await import(pathToFileURL(runtimeEntry).href)) as {
		start?: (options: Record<string, unknown>) => unknown;
	};
	if (typeof runtimeModule.start !== "function") {
		throw new Error(`运行时 ${manifest.runtime} 未导出 start()`);
	}

	return runtimeModule.start({ rootDir, pluginPaths: manifest.plugins, ...passThrough });
}
