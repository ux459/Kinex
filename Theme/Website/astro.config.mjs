import { defineConfig } from "astro/config";

// Kinex 0.1.8: Astro is the mandatory builder for the Website theme.
export default defineConfig({
  output: "static",
  site: "https://kinex.cobo.zh.kg",
  publicDir: "public",
  build: {
    format: "directory",
  },
});
