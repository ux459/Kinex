import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const designDir = path.resolve(here, "../../Theme/Website/src/styles");

export default {
  id: "design-default",
  name: "Kinex default design system",
  contract: "design",
  apply(ctx) {
    ctx.provide("design", {
      id: "default",
      dir: designDir,
      tokensFile: path.join(designDir, "tokens.css"),
    });

    ctx.hooks.on("build:afterWrite", async ({ distDir }) => {
      if (!existsSync(designDir)) return;
      await fs.cp(designDir, path.join(distDir, "design"), { recursive: true });
    });
  },
};
