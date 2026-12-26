import { defineConfig } from "astro/config";
import { kinexTheme } from "./packages/astro-driver/index.ts";

// Kinex guard: Astro must never build on its own. `kinex build` sets KINEX_BUILD=1
// before calling Astro's programmatic API, so a direct `astro build` fails here.
if (process.argv.includes("build") && process.env.KINEX_BUILD !== "1") {
	throw new Error(
		"[kinex] 禁止直接执行 astro build：构建必须经由 `kinex build`（Kinex 负责插件图、租户与产物）。",
	);
}

export default defineConfig({
	srcDir: ".",
	integrations: [kinexTheme({ theme: "./themes/kinex" })],
});
