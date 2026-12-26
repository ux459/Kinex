type MarkdownRuntimeDescriptor = {
	selector: string;
	initialize: (root: ParentNode) => Promise<void>;
};

const RUNTIME_BOUND_KEY = "markdownRuntimeBound";

function hasMatch(root: ParentNode, selector: string): boolean {
	if (root instanceof Element && root.matches(selector)) return true;
	return root.querySelector(selector) !== null;
}

const runtimeDescriptors: MarkdownRuntimeDescriptor[] = [
	{
		selector: "[data-audio-reader]",
		initialize: async (root) => {
			const { initAudioReaders } = await import("@kinex/theme/markdown-audio-reader/audio-reader.ts");
			initAudioReaders(root);
		},
	},
	{
		selector: "[data-acfun]",
		initialize: async (root) => {
			const { initAcFunEmbeds } = await import("@kinex/theme/markdown-acfun/acfun.ts");
			initAcFunEmbeds(root);
		},
	},
	{
		selector: "[data-bilibili]",
		initialize: async (root) => {
			const { initBilibiliEmbeds } = await import("@kinex/theme/markdown-bilibili/bilibili.ts");
			initBilibiliEmbeds(root);
		},
	},
	{
		selector: "[data-youtube]",
		initialize: async (root) => {
			const { initYouTubeEmbeds } = await import("@kinex/theme/markdown-youtube/youtube.ts");
			initYouTubeEmbeds(root);
		},
	},
	{
		selector: ".expressive-code",
		initialize: async (root) => {
			const { initCodeBlockCollapsing } = await import("@kinex/theme/core-markdown/code-collapse.ts");
			initCodeBlockCollapsing(root);
		},
	},
	{
		selector: ".copy-btn",
		initialize: async () => {
			const { initCodeCopyButtons } = await import("@kinex/theme/core-markdown/code-copy.ts");
			initCodeCopyButtons();
		},
	},
	{
		selector: ".m3-code-tree",
		initialize: async () => {
			const { initCodeTrees } = await import("@kinex/theme/markdown-trees/code-tree.ts");
			initCodeTrees();
		},
	},
	{
		selector: ".m3-option-group[data-option-group]",
		initialize: async (root) => {
			const { initOptionGroups } = await import("@kinex/theme/markdown-option-groups/option-groups.ts");
			initOptionGroups(root);
		},
	},
	{
		selector: "abbr.m3-abbreviation[data-abbreviation-expansion]",
		initialize: async (root) => {
			const { initAbbreviations } = await import("@kinex/theme/markdown-abbreviations/abbreviations.ts");
			initAbbreviations(root);
		},
	},
	{
		selector: ".m3-spoiler[data-spoiler]",
		initialize: async (root) => {
			const { initSpoilers } = await import("@kinex/theme/markdown-spoiler/spoilers.ts");
			initSpoilers(root);
		},
	},
	{
		selector: ".katex-display",
		initialize: async (root) => {
			const { initKaTeXScrollbars } = await import("@kinex/theme/core-markdown/katex-scroll.ts");
			initKaTeXScrollbars(root);
		},
	},
	{
		selector: ".custom-md .markdown-table-scroll",
		initialize: async (root) => {
			const { initMarkdownTablePreviews } = await import(
				"./markdown-table-preview.ts"
			);
			initMarkdownTablePreviews(root);
		},
	},
	{
		selector: ".markdown-mermaid[data-mermaid]",
		initialize: async () => {
			const { initMermaidDiagrams } = await import("@kinex/theme/markdown-mermaid/mermaid.ts");
			await initMermaidDiagrams();
		},
	},
	{
		selector: "[data-github-card][data-github-repo]",
		initialize: async (root) => {
			const { initGithubCards } = await import("@kinex/theme/markdown-github-card/github-cards.ts");
			initGithubCards(root);
		},
	},
];

/**
 * Loads interaction code only for Markdown syntax present inside `root`.
 * Generated HTML remains fully readable when an optional enhancement fails.
 */
export async function initMarkdownRuntime(
	root: ParentNode = document,
): Promise<void> {
	if (typeof document === "undefined") return;

	await Promise.all(
		runtimeDescriptors.map(async (descriptor) => {
			if (!hasMatch(root, descriptor.selector)) return;
			try {
				await descriptor.initialize(root);
			} catch (error) {
				console.error(
					`Failed to initialize Markdown runtime for ${descriptor.selector}`,
					error,
				);
			}
		}),
	);
}

/**
 * Installs one page-level lifecycle for server-rendered and Swup-replaced
 * Markdown. Call this from the Markdown content entry point only.
 */
export function bindMarkdownRuntime(): void {
	if (typeof document === "undefined") return;
	if (document.documentElement.dataset[RUNTIME_BOUND_KEY] === "true") return;
	document.documentElement.dataset[RUNTIME_BOUND_KEY] = "true";

	void initMarkdownRuntime();
	document.addEventListener("swup:content:replace", () => {
		queueMicrotask(() => {
			const container = document.getElementById("swup-container");
			void initMarkdownRuntime(container ?? document);
		});
	});
}
