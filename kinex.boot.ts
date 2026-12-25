import type { BootManifest } from "./packages/bootstrapper/src/index.ts";

const manifest: BootManifest = {
	runtime: "./packages/runtime/src/start.ts",
	plugins: ["./plugins/kinex/src/index.ts"],
};

export default manifest;
