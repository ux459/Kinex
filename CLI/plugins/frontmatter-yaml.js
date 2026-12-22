import { parse as parseYaml } from "yaml";
import { KinexError } from "../errors.js";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export default {
  id: "frontmatter-yaml",
  name: "YAML front matter",
  contract: "content-transform",
  apply(ctx) {
    ctx.hooks.on("content:transform", (entry) => {
      const raw = entry.raw ?? "";
      let data = {};
      let body = raw;
      const match = FRONTMATTER_RE.exec(raw);
      if (match) {
        try {
          data = parseYaml(match[1]) ?? {};
        } catch (error) {
          throw new KinexError(
            `Invalid YAML front matter in content/${entry.rel}: ${error.message}`,
          );
        }
        body = raw.slice(match[0].length).replace(/^\s+/, "");
      }
      if (data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new KinexError(
          `Front matter in content/${entry.rel} must be a YAML mapping.`,
        );
      }
      const frontmatter = { ...data };
      if (frontmatter.title !== undefined && typeof frontmatter.title !== "string") {
        throw new KinexError(
          `Front matter "title" in content/${entry.rel} must be a string.`,
        );
      }
      if (frontmatter.date !== undefined && frontmatter.date instanceof Date) {
        frontmatter.date = frontmatter.date.toISOString().slice(0, 10);
      }
      if (frontmatter.tags !== undefined && !Array.isArray(frontmatter.tags)) {
        throw new KinexError(
          `Front matter "tags" in content/${entry.rel} must be a list.`,
        );
      }
      entry.frontmatter = frontmatter;
      entry.body = body;
      if (!entry.frontmatter.title) entry.frontmatter.title = entry.slug;
      if (!Array.isArray(entry.frontmatter.tags)) entry.frontmatter.tags = [];
      return entry;
    });
  },
};
