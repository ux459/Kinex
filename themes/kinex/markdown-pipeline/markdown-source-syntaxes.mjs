import remarkDirective from "remark-directive";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { remarkCodeTree } from "@kinex/theme/markdown-trees/remark-code-tree.mjs";
import { remarkFileTree } from "@kinex/theme/markdown-trees/remark-file-tree.mjs";
import { remarkMermaid } from "@kinex/theme/markdown-mermaid/remark-mermaid.mjs";
import { createMarkdownSyntaxSnapshot } from "@kinex/theme/core-markdown/markdown-syntaxes.mjs";

const sourceSyntaxProcessor = unified()
	.use(remarkParse)
	.use(remarkDirective)
	.use(remarkFileTree)
	.use(remarkCodeTree)
	.use(remarkMermaid);

/**
 * Detects source-only syntax facts for integrations that run before Astro
 * exposes render frontmatter.
 */
export function getSourceMarkdownSyntaxSnapshot(source = "") {
	const tree = sourceSyntaxProcessor.runSync(
		sourceSyntaxProcessor.parse(source),
	);
	let hasExpressiveCode = false;

	visit(tree, "code", (_node, _index, parent) => {
		if (parent?.type === "containerDirective" && parent.name === "code-tree") {
			return;
		}

		hasExpressiveCode = true;
	});

	return createMarkdownSyntaxSnapshot(
		hasExpressiveCode ? ["expressive-code"] : [],
	);
}
