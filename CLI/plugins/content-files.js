import fs from "node:fs/promises";
import path from "node:path";
import { KinexError } from "../errors.js";

async function walk(dir, base = dir) {
  const result = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return result;
    throw error;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...(await walk(full, base)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      result.push(full);
    }
  }
  return result;
}

export default {
  id: "content-files",
  name: "File content source",
  contract: "content-source",
  apply(ctx) {
    ctx.provide("content-source", {
      async load({ contentDir, kernel }) {
        if (!contentDir) throw new KinexError("content-source requires a contentDir.");
        let exists = true;
        try {
          const stat = await fs.stat(contentDir);
          exists = stat.isDirectory();
        } catch {
          exists = false;
        }
        if (!exists) {
          throw new KinexError(
            `Content directory not found: ${contentDir}. Create content/posts or content/pages with Markdown files.`,
          );
        }
        const files = await walk(contentDir);
        const entries = [];
        const i18n = kernel?.config?.i18n || null;
        const localeByCode = new Map(
          (i18n?.locales || []).map((locale) => [locale.code, locale]),
        );
        for (const file of files) {
          const rel = path.relative(contentDir, file).split(path.sep).join("/");
          let parts = rel.split("/");
          let locale = null;
          if (i18n) {
            const match = localeByCode.get(parts[0]);
            if (match) {
              locale = match;
              parts = parts.slice(1);
            } else {
              locale = localeByCode.get(i18n.defaultLocale);
            }
          }
          const section = parts.length > 1 ? parts[0] : "";
          const kind = section === "posts" ? "post" : "page";
          const slug = path.basename(file, ".md");
          const basePath = kind === "post" ? `/posts/${slug}/` : `/${slug}/`;
          const url = `${locale?.prefix || ""}${basePath}`;
          const raw = await fs.readFile(file, "utf8");
          entries.push({
            file,
            rel,
            kind,
            slug,
            url,
            locale: locale?.code || null,
            raw,
            frontmatter: {},
            body: "",
            html: "",
          });
        }
        return entries;
      },
    });
  },
};
