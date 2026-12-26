import type { BootManifest } from "./packages/bootstrapper/index.ts";

const manifest: BootManifest = {
	runtime: "./packages/runtime/start.ts",
	plugins: ["./themes/kinex"],
};

export default manifest;
