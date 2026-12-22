import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

export default {
  id: "markdown-gfm",
  name: "GFM Markdown",
  contract: "markdown",
  apply(ctx) {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true });

    ctx.provide("markdown", {
      async render(source, { file } = {}) {
        const result = await processor.process({
          value: String(source ?? ""),
          path: file || undefined,
        });
        return String(result);
      },
    });
  },
};
