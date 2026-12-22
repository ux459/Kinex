import fs from "node:fs/promises";
import path from "node:path";

/** Escapes text for XML character data and attribute values. */
export function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function absolute(siteUrl, urlPath) {
  const base = String(siteUrl || "").replace(/\/+$/, "");
  return `${base}${urlPath}`;
}

function rfc822(date) {
  const value = new Date(String(date || "").trim());
  if (Number.isNaN(value.getTime())) return null;
  return value.toUTCString();
}

/**
 * Builds a feed, sitemap and robots.txt for one locale. Only pages that were
 * actually written are listed; nothing here invents a URL.
 */
export function buildFeeds({ siteUrl, title, description, language, pages, localePrefix }) {
  const posts = pages
    .filter((page) => page.kind === "post")
    .map((page) => ({
      title: page.title || page.slug,
      url: absolute(siteUrl, page.url),
      date: page.date || "",
      summary: page.description || page.summary || "",
    }))
    .sort((a, b) => (a.date === b.date ? a.url.localeCompare(b.url) : a.date < b.date ? 1 : -1));

  const updated = posts[0]?.date
    ? new Date(posts[0].date).toUTCString()
    : new Date().toUTCString();

  const feedItems = posts
    .map((post) => {
      const published = rfc822(post.date);
      return `    <item>
      <title>${xmlEscape(post.title)}</title>
      <link>${xmlEscape(post.url)}</link>
      <guid isPermaLink="true">${xmlEscape(post.url)}</guid>${
        published ? `\n      <pubDate>${published}</pubDate>` : ""
      }${
        post.summary ? `\n      <description>${xmlEscape(post.summary)}</description>` : ""
      }
    </item>`;
    })
    .join("\n");

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEscape(title)}</title>
    <link>${xmlEscape(absolute(siteUrl, localePrefix || "/"))}</link>
    <description>${xmlEscape(description)}</description>
    <language>${xmlEscape(language)}</language>
    <lastBuildDate>${updated}</lastBuildDate>
    <atom:link href="${xmlEscape(absolute(siteUrl, `${localePrefix}/feed.xml`))}" rel="self" type="application/rss+xml"/>
${feedItems}
  </channel>
</rss>
`;

  const sitemapEntries = pages
    .map((page) => {
      const lastmod = page.date && /^\d{4}-\d{2}-\d{2}$/.test(page.date) ? page.date : "";
      return `  <url>
    <loc>${xmlEscape(absolute(siteUrl, page.url))}</loc>${
      lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""
    }
  </url>`;
    })
    .join("\n");

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;

  return { feed, sitemap, postCount: posts.length };
}

function robots(siteUrl, { languages }) {
  const lines = ["User-agent: *", "Allow: /"];
  if (siteUrl) {
    const base = String(siteUrl).replace(/\/+$/, "");
    // The default locale has an empty prefix; it already owns the root sitemap.
    const roots = languages.filter((prefix) => prefix && prefix !== "/");
    lines.push("", `Sitemap: ${base}/sitemap.xml`);
    for (const prefix of roots) {
      lines.push(`Sitemap: ${base}${prefix}/sitemap.xml`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export default {
  id: "site-feeds",
  name: "Feed and sitemap",
  contract: "feeds",
  apply(ctx) {
    ctx.hooks.on("build:afterWrite", async ({ distDir, pages, entries }) => {
      const config = ctx.kernel.config;
      const siteUrl = config.url || "";

      // Group the written pages by locale prefix so each language gets its
      // own feed and sitemap, matching how routes were generated.
      const locales = new Map();
      const prefixOf = (url) => {
        for (const locale of config.i18n?.locales || []) {
          if (locale.prefix && url.startsWith(`${locale.prefix}/`)) return locale.prefix;
        }
        return "";
      };

      /**
       * Rendered pages carry only outPath; the route is derived from it so
       * the sitemap lists exactly the files that exist in dist/.
       */
      const routeOf = (outPath) => {
        const clean = String(outPath).replace(/index\.html$/, "");
        return clean.startsWith("/") ? clean : `/${clean}`;
      };

      for (const page of pages) {
        const outPath = page.outPath;
        if (!outPath || !outPath.endsWith("index.html")) continue;
        const url = routeOf(outPath);
        // Skip the admin and asset trees; they are not content routes.
        if (url.startsWith("/assets/") || url.startsWith("/__kinex")) continue;

        const prefix = prefixOf(url);
        const entry = (entries || []).find((candidate) => candidate.url === url);
        if (!locales.has(prefix)) locales.set(prefix, []);
        locales.get(prefix).push({
          url,
          kind: entry?.kind || "page",
          slug: entry?.slug || url.replace(/\/$/, "").split("/").pop() || "index",
          title: entry?.frontmatter?.title || entry?.slug || url,
          date: entry?.frontmatter?.date || "",
          description:
            entry?.frontmatter?.description ||
            entry?.frontmatter?.summary ||
            "",
        });
      }

      const written = [];
      for (const [prefix, localePages] of [...locales.entries()].sort()) {
        const locale = (config.i18n?.locales || []).find((item) => item.prefix === prefix);
        const { feed, sitemap } = buildFeeds({
          siteUrl,
          title: locale?.title || config.title || "",
          description: locale?.description || config.description || "",
          language: locale?.lang || config.language || "en",
          pages: localePages,
          localePrefix: prefix,
        });
        const dir = prefix ? path.join(distDir, prefix.replace(/^\//, "")) : distDir;
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(path.join(dir, "feed.xml"), feed);
        await fs.writeFile(path.join(dir, "sitemap.xml"), sitemap);
        written.push(prefix || "/");
      }

      const prefixes = [...locales.keys()].sort();
      await fs.writeFile(
        path.join(distDir, "robots.txt"),
        robots(siteUrl, { languages: prefixes }),
      );

      ctx.logger.info(
        `Wrote feed.xml and sitemap.xml for ${written.length} locale(s), plus robots.txt.`,
      );
    });
  },
};
