import { parse } from "node-html-parser";

/**
 * Turn rendered Markdown into a chapter outline.
 *
 * Every `h2`/`h3` that has no id gets a stable, URL-safe one so an in-page
 * menu can link to it. Headings that already carry an id (or wrap an
 * `<a id="...">` anchor written by the author) keep it and are still listed,
 * so hand-written anchors such as `## <a id="quickstart"></a>Quickstart`
 * keep working with the generated menu.
 */
export function decorateHeadings(html, { levels = [2, 3], prefix = "section" } = {}) {
  const text = String(html ?? "");
  if (!text) return { html: text, headings: [] };
  const root = parse(text, { comment: false });
  const used = new Set();
  const headings = [];

  for (const node of root.querySelectorAll("h1, h2, h3")) {
    const level = Number(node.tagName.slice(1));
    const existingAnchor = node.querySelector("a[id]");
    let id = node.getAttribute("id") || existingAnchor?.getAttribute("id") || "";
    if (!id) {
      const base = slugify(node.textContent, prefix);
      id = base;
      let suffix = 2;
      while (used.has(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
      }
      node.setAttribute("id", id);
    }
    used.add(id);
    if (!levels.includes(level)) continue;
    headings.push({
      id,
      level,
      text: node.textContent.replace(/\s+/g, " ").trim(),
    });
  }

  return { html: root.toString(), headings };
}

export function slugify(value, fallback = "section") {
  const slug = String(value ?? "")
    .toLowerCase()
    .replace(/<[^>]*>/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || fallback;
}
