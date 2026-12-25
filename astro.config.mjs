import { defineConfig } from "astro/config";
import kinexRoutes from "./packages/astro-driver/src/routes.ts";
import shirones from "./src/integration/index.ts";

// Kinex guard: Astro must never build on its own. `kinex build` sets KINEX_BUILD=1
// before calling Astro's programmatic API, so a direct `astro build` fails here.
if (process.argv.includes("build") && process.env.KINEX_BUILD !== "1") {
	throw new Error(
		"[kinex] 禁止直接执行 astro build：构建必须经由 `kinex build`（Kinex 负责插件图、租户与产物）。",
	);
}

// The integration drives every mode, this repository included: integrations,
// fonts, markdown, vite aliases/plugins, trailingSlash and the image endpoint
// all come from `src/integration/` and `src/config/integrationsConfig.ts`.
// Do not re-add per-mode config here — update `src/config/` so both modes
// stay in lockstep (see `src/config/README.md`).
export default defineConfig({
	integrations: [kinexRoutes(), shirones()],
});
