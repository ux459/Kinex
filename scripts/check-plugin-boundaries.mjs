#!/usr/bin/env node
/**
 * Theme plugin boundary checker.
 *
 * Scans every `themes/kinex/<plugin>/kinex.plugin.ts`, follows imports across
 * plugin directories (`@kinex/theme/<id>/...` or relative `../<id>/...`) and
 * asserts that `manifest.requires` covers each dependency at exactly
 * `<id>@0.1.0`. It also validates theme metadata, directory/manifest identity,
 * unique `theme` capability, dependency existence, version pins and cycles.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const themeRoot = join(root, "themes", "kinex");
const PREFIX = "@kinex/theme/";
const VERSION = "0.1.0";
const issues = [];

const fail = (message) => issues.push(message);

// theme.json is metadata only: identity fields, never a plugin list.
const themeJsonPath = join(themeRoot, "theme.json");
if (!existsSync(themeJsonPath)) {
	fail("missing themes/kinex/theme.json");
} else {
	let meta;
	try {
		meta = JSON.parse(readFileSync(themeJsonPath, "utf8"));
	} catch (error) {
		fail(`invalid theme.json: ${error.message}`);
	}
	if (meta && typeof meta === "object" && !Array.isArray(meta)) {
		const keys = Object.keys(meta).sort().join(",");
		if (keys !== "id,kinex,name,version") {
			fail(`theme.json must have exactly id,name,version,kinex (got ${keys})`);
		}
		if (meta.id !== "kinex") fail(`theme.json id must be "kinex" (got ${meta.id})`);
		if (meta.version !== VERSION) fail(`theme.json version must be ${VERSION}`);
		if (meta.kinex !== VERSION) fail(`theme.json kinex must be ${VERSION}`);
	} else {
		fail("theme.json must be a JSON object");
	}
}

const dirs = readdirSync(themeRoot, { withFileTypes: true })
	.filter((e) => e.isDirectory() && !e.name.startsWith("."))
	.map((e) => e.name)
	.sort();
const plugins = new Map();

const SOURCE_EXT = /\.(astro|svelte|ts|tsx|mts|js|mjs|jsx|css|scss|styl)$/;
function walk(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			if (entry.name !== "node_modules") walk(full, out);
		} else if (entry.isFile() && SOURCE_EXT.test(entry.name)) {
			out.push(full);
		}
	}
	return out;
}

const SPECIFIER_RE = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)["']([^"']+)["']/g;

function importedPlugins(pluginId) {
	const out = new Map();
	for (const file of walk(join(themeRoot, pluginId))) {
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(SPECIFIER_RE)) {
			const specifier = match[1];
			if (specifier.startsWith(PREFIX)) {
				const target = specifier.slice(PREFIX.length).split("/")[0];
				if (target !== pluginId) {
					if (!out.has(target)) out.set(target, []);
					out.get(target).push(`${relative(root, file)} -> ${specifier}`);
				}
			} else if (specifier.startsWith(".")) {
				const resolved = resolve(dirname(file), specifier);
				const rel = relative(themeRoot, resolved);
				if (rel.startsWith("..")) continue;
				const target = rel.split(sep)[0];
				if (target && target !== pluginId && dirs.includes(target)) {
					if (!out.has(target)) out.set(target, []);
					out.get(target).push(`${relative(root, file)} -> ${specifier}`);
				}
			}
		}
	}
	return out;
}

for (const dir of dirs) {
	const entry = join(themeRoot, dir, "kinex.plugin.ts");
	if (!existsSync(entry)) {
		// Directories without an entry are not plugins (none expected today).
		if (existsSync(join(themeRoot, dir)) && statSync(join(themeRoot, dir)).isDirectory()) {
			// Allow non-plugin asset directories silently only when no source? Keep strict.
		}
		continue;
	}
	let mod;
	try {
		mod = await import(pathToFileURL(entry).href);
	} catch (error) {
		fail(`${dir}: cannot import entry: ${error.message}`);
		continue;
	}
	const definition = mod.default;
	const manifest = definition?.manifest;
	if (!manifest) {
		fail(`${dir}: kinex.plugin.ts has no default definePlugin() with manifest`);
		continue;
	}
	if (manifest.id !== dir) fail(`${dir}: manifest.id is "${manifest.id}"`);
	if (manifest.version !== VERSION) fail(`${dir}: version must be ${VERSION}`);
	if (manifest.scope !== "tenant") fail(`${dir}: scope must be "tenant"`);
	if (manifest.isolation !== "in-process") fail(`${dir}: isolation must be "in-process"`);
	if (manifest.kinex !== VERSION) fail(`${dir}: kinex must be ${VERSION}`);
	plugins.set(dir, manifest);
}

const owners = new Map();
for (const [id, manifest] of plugins) {
	for (const cap of manifest.provides ?? []) {
		if (!owners.has(cap)) owners.set(cap, []);
		owners.get(cap).push(id);
	}
}
for (const [cap, list] of owners) {
	if (list.length > 1) fail(`capability "${cap}" provided by multiple plugins: ${list.join(", ")}`);
}
if ((owners.get("theme") ?? []).length !== 1) {
	fail(`exactly one plugin must provide "theme" (got ${(owners.get("theme") ?? []).length})`);
}

for (const [id, manifest] of plugins) {
	const imports = importedPlugins(id);
	const declared = new Map();
	for (const raw of manifest.requires ?? []) {
		const match = /^([^@]+)@(.+)$/.exec(raw);
		if (!match) {
			fail(`${id}: requires "${raw}" is not an exact id@version`);
			continue;
		}
		declared.set(match[1], match[2]);
		if (match[2] !== VERSION) fail(`${id}: requires ${raw} must pin @${VERSION}`);
		if (!plugins.has(match[1])) fail(`${id}: requires missing plugin "${match[1]}"`);
		else if (plugins.get(match[1]).version !== match[2]) {
			fail(`${id}: requires ${match[1]}@${match[2]}, actual ${plugins.get(match[1]).version}`);
		}
	}
	for (const [target, sites] of imports) {
		if (!plugins.has(target)) {
			fail(`${id}: imports unknown plugin "${target}" (${sites[0]})`);
			continue;
		}
		if (!declared.has(target)) {
			fail(`${id}: cross-plugin import ${target} not declared in requires (${sites[0]})`);
		} else if (declared.get(target) !== VERSION) {
			fail(`${id}: requires ${target}@${declared.get(target)} must be @${VERSION} (${sites[0]})`);
		}
	}
	for (const target of declared.keys()) {
		if (plugins.has(target) && !imports.has(target)) {
			fail(`${id}: requires ${target} but has no cross-plugin import`);
		}
	}
}

// Cycle check over requires edges.
const state = new Map();
function visit(id, stack = []) {
	if (state.get(id) === 2) return;
	if (state.get(id) === 1) {
		fail(`dependency cycle: ${[...stack, id].join(" -> ")}`);
		return;
	}
	state.set(id, 1);
	const manifest = plugins.get(id);
	for (const raw of manifest.requires ?? []) {
		const target = String(raw).split("@")[0];
		if (plugins.has(target)) visit(target, [...stack, id]);
	}
	state.set(id, 2);
}
for (const id of plugins.keys()) visit(id);

if (issues.length > 0) {
	console.error(`[kinex] plugin boundary check failed (${issues.length}):`);
	for (const issue of issues) console.error(`  - ${issue}`);
	process.exit(1);
}
console.log(`[kinex] plugin boundaries ok: ${plugins.size} plugins, ${owners.size} capabilities`);
