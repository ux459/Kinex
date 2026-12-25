import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Pool } from "mysql2/promise";
import { resolveTenant } from "../../db/src/seed.ts";

export interface DbPostRow {
	slug: string;
	title: string;
	published_at: Date | string | null;
	payload: unknown;
}

interface PostPayload {
	body?: string;
	description?: string;
	updated?: string;
	tags?: string[];
	category?: string;
	pinned?: boolean;
	draft?: boolean;
	image?: string;
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export function isValidSlug(slug: string): boolean {
	return SLUG_PATTERN.test(slug);
}

function yaml(value: string): string {
	// JSON strings are valid YAML scalars and handle quotes/escapes for us.
	return JSON.stringify(value);
}

function toIsoDate(value: Date | string | null): string | null {
	if (!value) return null;
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return null;
	// MySQL DATETIME has no zone; format local parts instead of shifting through UTC.
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

/** DB row -> Astro content markdown. Frontmatter matches src/content.config.ts. */
export function renderPostMarkdown(row: DbPostRow): string {
	const payload = (row.payload ?? {}) as PostPayload;
	const lines: string[] = ["---", `title: ${yaml(row.title)}`];

	const published = toIsoDate(row.published_at);
	if (published) lines.push(`published: ${published}`);
	if (payload.updated) lines.push(`updated: ${toIsoDate(payload.updated) ?? payload.updated}`);
	if (payload.description) lines.push(`description: ${yaml(payload.description)}`);
	if (payload.image) lines.push(`image: ${yaml(payload.image)}`);
	if (payload.tags && payload.tags.length > 0) {
		lines.push(`tags: [${payload.tags.map((tag) => yaml(tag)).join(", ")}]`);
	}
	if (payload.category) lines.push(`category: ${yaml(payload.category)}`);
	if (payload.pinned) lines.push("pinned: true");
	if (payload.draft) lines.push("draft: true");
	lines.push("---", "", payload.body ?? "");

	return lines.join("\n");
}

export interface DbPageRow {
	slug: string;
	title: string;
	body: string | null;
	updated_at: Date | string | null;
}

export function renderPageMarkdown(row: DbPageRow): string {
	const lines = ["---", `title: ${yaml(row.title)}`];
	const updated = toIsoDate(row.updated_at);
	if (updated) lines.push(`updated: ${updated}`);
	lines.push("---", "", row.body ?? "");
	return lines.join("\n");
}

export interface SyncResult {
	written: number;
	removed: number;
	skipped: string[];
}

const MANIFEST = ".kinex-generated.json";

interface MaterializeItem {
	slug: string;
	markdown: string;
}

/** Writes markdown files and removes anything the previous manifest owned but the DB no longer has. */
function materialize(dir: string, items: MaterializeItem[], skipped: string[]): SyncResult {
	mkdirSync(dir, { recursive: true });
	const manifestPath = path.join(dir, MANIFEST);
	const previous: string[] = existsSync(manifestPath)
		? (JSON.parse(readFileSync(manifestPath, "utf8")) as string[])
		: [];

	const written = items.map((item) => item.slug);
	for (const item of items) {
		writeFileSync(path.join(dir, `${item.slug}.md`), item.markdown);
	}

	let removed = 0;
	for (const slug of previous) {
		if (written.includes(slug)) continue;
		const file = path.join(dir, `${slug}.md`);
		if (existsSync(file)) {
			rmSync(file);
			removed += 1;
		}
	}

	writeFileSync(manifestPath, `${JSON.stringify(written, null, "\t")}\n`);
	return { written: written.length, removed, skipped };
}

/**
 * Materializes published posts from MySQL before an Astro build. Files are
 * disposable: the manifest tracks what this function owns.
 */
export async function syncPostsFromDb(
	pool: Pool,
	tenantIdOrSlug: string,
	postsDir: string,
): Promise<SyncResult> {
	const tenant = await resolveTenant(pool, tenantIdOrSlug);
	if (!tenant) throw new Error(`内容同步失败：未知租户 ${tenantIdOrSlug}`);

	const [rows] = await pool.query<
		Array<{ slug: string; title: string; published_at: Date | null; payload: unknown }>
	>(
		"SELECT slug, title, published_at, payload FROM post WHERE tenant_id = ? AND status = 'published' ORDER BY published_at DESC",
		[tenant.id],
	);

	const items: MaterializeItem[] = [];
	const skipped: string[] = [];
	for (const row of rows) {
		if (!isValidSlug(row.slug)) {
			skipped.push(row.slug);
			continue;
		}
		items.push({ slug: row.slug, markdown: renderPostMarkdown(row) });
	}

	return materialize(postsDir, items, skipped);
}

/** Materializes admin-created pages (/p/<slug>) from the `page` table. */
export async function syncPagesFromDb(
	pool: Pool,
	tenantIdOrSlug: string,
	pagesDir: string,
): Promise<SyncResult> {
	const tenant = await resolveTenant(pool, tenantIdOrSlug);
	if (!tenant) throw new Error(`内容同步失败：未知租户 ${tenantIdOrSlug}`);

	const [rows] = await pool.query<
		Array<{ slug: string; title: string; body: string | null; updated_at: Date | null }>
	>(
		"SELECT slug, title, body, updated_at FROM page WHERE tenant_id = ? AND status = 'published' ORDER BY slug",
		[tenant.id],
	);

	const items: MaterializeItem[] = [];
	const skipped: string[] = [];
	for (const row of rows) {
		if (!isValidSlug(row.slug)) {
			skipped.push(row.slug);
			continue;
		}
		items.push({ slug: row.slug, markdown: renderPageMarkdown(row) });
	}

	return materialize(pagesDir, items, skipped);
}
