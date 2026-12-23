import fs from "node:fs/promises";
import { existsSync } from "node:fs";

export default {
  id: "asset-copy",
  name: "Public asset copy",
  contract: "assets",
  apply(ctx) {
    ctx.provide("assets", {
      publicDir: ctx.paths.public,
    });

    ctx.hooks.on("build:afterWrite", async ({ distDir }) => {
      if (!existsSync(ctx.paths.public)) return;
      await fs.cp(ctx.paths.public, distDir, { recursive: true });
    });
  },
};
