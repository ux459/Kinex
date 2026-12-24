import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { scanDirectAstroBuilds } from "../src/guard.ts";

function withPackage(scripts: Record<string, string>): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), "kinex-guard-"));
	writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts }));
	return dir;
}

test("扫描出直接调用 astro build 的脚本", () => {
	const dir = withPackage({
		build: "node sync.mjs && astro build && npx pagefind",
		"build:fast": "astro  build",
	});
	try {
		const issues = scanDirectAstroBuilds(dir);
		assert.deepEqual(
			issues.map((issue) => issue.code),
			["direct-astro-build", "direct-astro-build"],
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("astro dev / preview / kinex build 不算违规", () => {
	const dir = withPackage({
		dev: "astro dev",
		preview: "astro preview",
		build: "node packages/cli/src/bin.ts build",
	});
	try {
		assert.deepEqual(scanDirectAstroBuilds(dir), []);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
