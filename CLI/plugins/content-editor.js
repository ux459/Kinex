import fs from "node:fs/promises";
import path from "node:path";
import { stringify as stringifyYaml } from "yaml";
import { KinexError } from "../errors.js";

const ADMIN_PREFIX = "/__kinex";
const SECTIONS = new Set(["posts", "pages"]);
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
/** Front matter keys the editor knows how to write back. */
const EDITABLE_FIELDS = ["title", "eyebrow", "summary", "date", "description", "draft"];

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export function splitDocument(text) {
  const match = FRONTMATTER_RE.exec(text ?? "");
  if (!match) return { frontmatterText: "", body: text ?? "" };
  return {
    frontmatterText: match[1],
    body: (text ?? "").slice(match[0].length),
  };
}

export function joinDocument(frontmatter, body) {
  const yaml = stringifyYaml(frontmatter, { lineWidth: 0 }).trimEnd();
  const trimmedBody = String(body ?? "").replace(/^\s*\n/, "");
  return `---\n${yaml}\n---\n\n${trimmedBody.trimEnd()}\n`;
}

/**
 * Resolves a content path from user input and refuses anything that would
 * escape content/. Every write in this plugin goes through here.
 */
export function resolveContentPath(contentDir, { locale, section, slug } = {}) {
  if (section !== undefined && !SECTIONS.has(section)) {
    throw new KinexError(`Unknown section "${section}". Use "posts" or "pages".`);
  }
  if (slug !== undefined && !SLUG_RE.test(slug)) {
    throw new KinexError(
      `Slug "${slug}" must be lowercase letters, digits or hyphens, starting with a letter or digit.`,
    );
  }
  if (locale !== undefined && locale !== null && locale !== "") {
    if (!SLUG_RE.test(locale)) {
      throw new KinexError(`Unknown locale "${locale}".`);
    }
  }

  const parts = [contentDir];
  if (locale) parts.push(locale);
  if (section) parts.push(section);
  if (slug) parts.push(`${slug}.md`);

  const full = path.resolve(...parts);
  const root = path.resolve(contentDir);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new KinexError("Refusing to touch a path outside content/.");
  }
  return full;
}

export default {
  id: "content-editor",
  name: "Content editor",
  contract: "content-editor",
  apply(ctx) {
    const contentDir = ctx.paths.content;

    const listContent = async () => {
      const kernel = ctx.kernel;
      const source = ctx.resolve("content-source");
      const entries = await source.load({ contentDir, kernel });
      return entries.map((entry) => {
        const parsed = splitDocument(entry.raw);
        return {
          rel: entry.rel,
          kind: entry.kind,
          slug: entry.slug,
          url: entry.url,
          locale: entry.locale,
          frontmatterText: parsed.frontmatterText,
          body: parsed.body,
          length: entry.raw.length,
        };
      });
    };

    const readContent = async ({ rel }) => {
      const root = path.resolve(contentDir);
      const target = path.resolve(root, rel);
      if (!target.startsWith(root + path.sep)) {
        throw new KinexError("Refusing to read a path outside content/.");
      }
      const text = await fs.readFile(target, "utf8");
      return { rel, text, ...splitDocument(text) };
    };

    const validate = ({ title, slug, section, date }) => {
      const problems = [];
      if (!String(title ?? "").trim()) problems.push("Title is required.");
      if (slug !== undefined && !SLUG_RE.test(slug)) {
        problems.push("Slug must be lowercase letters, digits or hyphens.");
      }
      if (section !== undefined && !SECTIONS.has(section)) {
        problems.push('Section must be "posts" or "pages".');
      }
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        problems.push("Date must look like 2026-12-20.");
      }
      return problems;
    };

    const saveContent = async ({ rel, frontmatter, body }) => {
      const entries = await listContent();
      const existing = entries.find((entry) => entry.rel === rel);
      if (!existing) throw new KinexError(`No content file at content/${rel}.`);

      const problems = validate({
        title: frontmatter.title,
        date: frontmatter.date,
      });
      if (problems.length) throw new KinexError(problems.join(" "));

      const kept = {};
      for (const field of EDITABLE_FIELDS) {
        const value = frontmatter[field];
        if (field === "draft") {
          if (value === true) kept.draft = true;
          continue;
        }
        if (value === undefined || value === null || value === "") continue;
        kept[field] = String(value);
      }

      const target = path.resolve(contentDir, rel);
      // Keep a copy before overwriting so a bad save is recoverable.
      const backup = `${target}.bak`;
      const original = await fs.readFile(target, "utf8");
      await fs.writeFile(backup, original);
      await fs.writeFile(target, joinDocument(kept, body));

      let buildError = null;
      try {
        await ctx.kernel.build();
      } catch (error) {
        // The page did not build: put the original back rather than leave
        // the site broken.
        await fs.writeFile(target, original);
        buildError = error instanceof Error ? error.message : String(error);
      }
      return { ok: !buildError, buildError, backup: path.basename(backup) };
    };

    const createContent = async ({ section, locale, slug, title, body }) => {
      const problems = validate({ title, slug, section });
      if (problems.length) throw new KinexError(problems.join(" "));

      const dir = resolveContentPath(contentDir, { section, locale: locale || null });
      await fs.mkdir(dir, { recursive: true });
      const target = resolveContentPath(contentDir, {
        section,
        locale: locale || null,
        slug,
      });

      try {
        await fs.access(target);
        throw new KinexError(`content/${path.relative(contentDir, target)} already exists.`);
      } catch (error) {
        if (error instanceof KinexError) throw error;
        /* ENOENT is the good case */
      }

      const frontmatter = { title: String(title).trim() };
      if (section === "posts") {
        frontmatter.date = new Date().toISOString().slice(0, 10);
      }
      await fs.writeFile(target, joinDocument(frontmatter, body ?? ""));
      await ctx.kernel.build();
      return { rel: path.relative(contentDir, target).split(path.sep).join("/") };
    };

    const deleteContent = async ({ rel }) => {
      const target = path.resolve(contentDir, rel);
      if (!target.startsWith(path.resolve(contentDir) + path.sep)) {
        throw new KinexError("Refusing to delete a path outside content/.");
      }
      const original = await fs.readFile(target, "utf8");
      await fs.writeFile(`${target}.bak`, original);
      await fs.rm(target);
      try {
        await ctx.kernel.build();
      } catch {
        await fs.writeFile(target, original);
        throw new KinexError("The site failed to build without this file; it was restored.");
      }
      return { removed: rel };
    };

    ctx.provide("content-editor", {
      listContent,
      readContent,
      saveContent,
      createContent,
      deleteContent,
      validate,
      resolveContentPath,
    });
  },
};
