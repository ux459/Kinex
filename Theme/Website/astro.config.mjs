import { defineConfig } from "astro/config";

// Kinex 0.1.8: Astro builds the official Website theme. Site kernels and
// motion commands never go through this config.
export default defineConfig({
  output: "static",
  site: "https://kinex.cobo.zh.kg",
  publicDir: "public",
  build: {
    format: "directory",
  },
});
