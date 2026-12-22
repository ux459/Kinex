import { spawn } from "node:child_process";
import { readFileSync as fsSyncRead, statSync as fsSyncStat } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KinexError } from "./errors.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const packageRoot = path.resolve(here, "..");
export const websiteRoot = path.join(packageRoot, "Theme", "Website");
export const defaultOutDir = path.join(packageRoot, "dist", "website");

// 0.1.8: Astro is the mandatory builder. No Liquid/legacy builder path exists.
export function assertAstroBuilder() {
  const pkg = JSON.parse(
    fsSyncRead(path.join(packageRoot, "package.json")),
  );
  if (!pkg.dependencies?.astro) {
    throw new KinexError(
      "Kinex 0.1.8 requires astro as a mandatory dependency in package.json.",
    );
  }
  const config = path.join(websiteRoot, "astro.config.mjs");
  try {
    const stat = fsSyncStat(config);
    if (!stat.isFile()) throw new Error("not a file");
  } catch {
    throw new KinexError(`Missing Astro theme config: ${config}`);
  }
  const bin = path.join(packageRoot, "node_modules", ".bin", "astro");
  try {
    fsSyncStat(bin);
  } catch {
    throw new KinexError("Astro executable not found. Run `npm install` first.");
  }
  return { bin, config, websiteRoot, outDir: defaultOutDir };
}

export async function buildWebsite({ outDir = defaultOutDir, verbose = true } = {}) {
  const { bin, websiteRoot: root } = assertAstroBuilder();
  const args = ["build", "--root", root, "--outDir", outDir];
  const code = await runProcess(bin, args, root, verbose);
  if (code !== 0) {
    throw new KinexError(`Astro build failed with exit code ${code}.`);
  }
  const cname = path.join(outDir, "CNAME");
  try {
    const content = (await fs.readFile(cname, "utf8")).trim();
    if (content !== "kinex.cobo.zh.kg") {
      throw new KinexError(`Unexpected CNAME in build output: ${content}`);
    }
  } catch (error) {
    if (error instanceof KinexError) throw error;
    throw new KinexError(`Build output is missing CNAME: ${cname}`);
  }
  return { outDir, cname: "kinex.cobo.zh.kg" };
}

export async function devWebsite({ port = 4321 } = {}) {
  const { bin, websiteRoot: root } = assertAstroBuilder();
  return runProcess(bin, ["dev", "--root", root, "--port", String(port)], root, true);
}

function runProcess(bin, args, cwd, verbose) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd,
      stdio: verbose ? "inherit" : "ignore",
      env: { ...process.env },
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}
