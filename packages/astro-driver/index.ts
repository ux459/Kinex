import type { BuildMode } from "../build/plan.ts";

export interface AstroBuildRequest {
	rootDir: string;
	tenantId: string;
	mode: BuildMode;
	outDir: string;
}

/**
 * The only place allowed to touch Astro's programmatic API. Kinex sets the
 * KINEX_BUILD flag so astro.config.mjs accepts the build; a direct
 * `astro build` never sets it and fails fast.
 */
export async function runAstroBuild(request: AstroBuildRequest): Promise<void> {
	process.env.KINEX_BUILD = "1";
	process.env.KINEX_TENANT = request.tenantId;
	process.env.KINEX_BUILD_MODE = request.mode;

	let astro: { build?: (config: Record<string, unknown>) => Promise<unknown> };
	try {
		astro = (await import("astro")) as typeof astro;
	} catch {
		throw new Error("astro 未安装：请先 pnpm install，再运行 kinex build");
	}

	if (typeof astro.build !== "function") {
		throw new Error("当前 astro 版本没有导出程序化 build()，无法经由 Kinex 构建");
	}

	await astro.build({ root: request.rootDir, outDir: request.outDir });
}

export { kinexTheme } from "./integration/index.ts";
export { default } from "./integration/index.ts";
