import { unified } from "@astrojs/markdown-remark";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeComponents from "rehype-components"; /* Render the custom directive content */
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import remarkDirective from "remark-directive"; /* Handle directives */
import remarkMath from "remark-math";
import remarkSectionize from "remark-sectionize";
import { siteConfig } from "@kinex/theme/core-config/siteConfig.ts";
import { i18n } from "@kinex/theme/core-config/translation.ts";
import { remarkCodeTree } from "@kinex/theme/markdown-trees/remark-code-tree.mjs";
import { remarkFileTree } from "@kinex/theme/markdown-trees/remark-file-tree.mjs";
import { CodeTreeComponent } from "@kinex/theme/markdown-trees/rehype-code-tree.mjs";
import {
	CollapsePanelsComponent,
	rehypeCollapseGroups,
} from "@kinex/theme/markdown-collapse-panels/rehype-collapse-panels.mjs";
import {
	FieldComponent,
	FieldGroupComponent,
} from "@kinex/theme/markdown-fields/rehype-fields.mjs";
import { FileTreeComponent } from "@kinex/theme/markdown-trees/rehype-file-tree.mjs";
import {
	OptionGroupsComponent,
	rehypeOptionGroupIds,
} from "@kinex/theme/markdown-option-groups/rehype-option-groups.mjs";
import { StepsComponent } from "@kinex/theme/markdown-steps/rehype-steps.mjs";
import { remarkAbbreviations } from "@kinex/theme/markdown-abbreviations/remark-abbreviations.mjs";
import { remarkAcFun } from "@kinex/theme/markdown-acfun/remark-acfun.mjs";
import { remarkAdmonitions } from "@kinex/theme/markdown-admonitions/remark-admonitions.mjs";
import { remarkArtPlayer } from "@kinex/theme/markdown-artplayer/remark-artplayer.mjs";
import { remarkAudioReader } from "@kinex/theme/markdown-audio-reader/remark-audio-reader.mjs";
import { remarkBilibili } from "@kinex/theme/markdown-bilibili/remark-bilibili.mjs";
import { remarkCollapsePanels } from "@kinex/theme/markdown-collapse-panels/remark-collapse-panels.mjs";
import { remarkContentAnnotations } from "@kinex/theme/markdown-content-annotations/remark-content-annotations.mjs";
import { remarkFields } from "@kinex/theme/markdown-fields/remark-fields.mjs";
import { remarkIncludes } from "@kinex/theme/markdown-includes/remark-includes.mjs";
import { remarkMarker } from "@kinex/theme/markdown-marker/remark-marker.mjs";
import { remarkOptionGroups } from "@kinex/theme/markdown-option-groups/remark-option-groups.mjs";
import { remarkRestoreBareDirectives } from "@kinex/theme/core-markdown/remark-restore-bare-directives.mjs";
import { remarkYouTube } from "@kinex/theme/markdown-youtube/remark-youtube.mjs";
import { AcFunComponent } from "@kinex/theme/markdown-acfun/rehype-component-acfun.mjs";
import { AdmonitionComponent } from "@kinex/theme/markdown-admonitions/rehype-component-admonition.mjs";
import { ArtPlayerComponent } from "@kinex/theme/markdown-artplayer/rehype-component-artplayer.mjs";
import { AudioReaderComponent } from "@kinex/theme/markdown-audio-reader/rehype-component-audio-reader.mjs";
import { BilibiliComponent } from "@kinex/theme/markdown-bilibili/rehype-component-bilibili.mjs";
import { GithubCardComponent } from "@kinex/theme/markdown-github-card/rehype-component-github-card.mjs";
import { ImageGridComponent } from "@kinex/theme/markdown-images/rehype-component-image-grid.mjs";
import { MarkerComponent } from "@kinex/theme/markdown-marker/rehype-component-marker.mjs";
import { SpoilerComponent } from "@kinex/theme/markdown-spoiler/rehype-component-spoiler.mjs";
import { YouTubeComponent } from "@kinex/theme/markdown-youtube/rehype-component-youtube.mjs";
import { rehypeMarkdownImages } from "@kinex/theme/markdown-images/rehype-markdown-images.mjs";
import { rehypeMermaidFallback } from "@kinex/theme/markdown-mermaid/rehype-mermaid-fallback.mjs";
import { rehypeResponsiveTables } from "@kinex/theme/markdown-images/rehype-responsive-tables.mjs";
import { parseDirectiveNode } from "@kinex/theme/core-markdown/remark-directive-rehype.js";
import { remarkEscapeNumericColons } from "@kinex/theme/core-markdown/remark-escape-numeric-colons.mjs";
import { remarkExcerpt } from "@kinex/theme/markdown-excerpt/remark-excerpt.js";
import { remarkFeatureProbes } from "@kinex/theme/markdown-feature-probes/remark-feature-probes.mjs";
import { remarkMermaid } from "@kinex/theme/markdown-mermaid/remark-mermaid.mjs";
import { remarkReadingTime } from "@kinex/theme/markdown-reading-time/remark-reading-time.mjs";
import {
	extendMarkdownPlugins,
	readMarkdownExtensions,
} from "@kinex/theme/core-markdown/markdown-extensions.mjs";

// This processor is executed directly by Node tests, so avoid runtime imports
// of TypeScript enums (unsupported by Node's strip-only TypeScript loader).
const fieldI18nKeys = {
	required: "fieldRequired",
	optional: "fieldOptional",
	deprecated: "fieldDeprecated",
};

/**
 * 站点统一 Remark 插件链（单一事实来源）
 */
export const siteRemarkPlugins = [
	remarkEscapeNumericColons,
	remarkIncludes,
	remarkContentAnnotations,
	remarkAbbreviations,
	remarkAdmonitions,
	remarkCollapsePanels,
	remarkOptionGroups,
	remarkMarker,
	remarkMath,
	remarkFileTree,
	remarkCodeTree,
	remarkFields,
	remarkMermaid,
	remarkReadingTime,
	remarkExcerpt,
	remarkDirective,
	remarkRestoreBareDirectives,
	remarkAcFun,
	remarkAudioReader,
	remarkArtPlayer,
	remarkBilibili,
	remarkYouTube,
	remarkFeatureProbes,
	remarkSectionize,
	parseDirectiveNode,
];

/**
 * 站点统一 Rehype 插件链（单一事实来源）
 */
export const siteRehypePlugins = [
	rehypeKatex,
	rehypeSlug,
	rehypeCollapseGroups,
	rehypeOptionGroupIds,
	[
		rehypeComponents,
		{
			components: {
				acfun: AcFunComponent,
				"audio-reader": AudioReaderComponent,
				artplayer: ArtPlayerComponent,
				bilibili: BilibiliComponent,
				youtube: YouTubeComponent,
				collapse: CollapsePanelsComponent,
				tabs: OptionGroupsComponent,
				"file-tree": FileTreeComponent,
				"field-group": FieldGroupComponent,
				field: (properties, children) =>
					FieldComponent(
						{
							...properties,
							"label-required": i18n(fieldI18nKeys.required),
							"label-optional": i18n(fieldI18nKeys.optional),
							"label-deprecated": i18n(fieldI18nKeys.deprecated),
						},
						children,
					),
				"code-tree": CodeTreeComponent,
				steps: StepsComponent,
				github: GithubCardComponent,
				grid: ImageGridComponent,
				note: (x, y) => AdmonitionComponent(x, y, "note"),
				info: (x, y) => AdmonitionComponent(x, y, "info"),
				tip: (x, y) => AdmonitionComponent(x, y, "tip"),
				important: (x, y) => AdmonitionComponent(x, y, "important"),
				caution: (x, y) => AdmonitionComponent(x, y, "caution"),
				warning: (x, y) => AdmonitionComponent(x, y, "warning"),
				"admonition-details": (x, y) => AdmonitionComponent(x, y, "details"),
				"m3-mark": MarkerComponent,
				spoiler: SpoilerComponent,
			},
		},
	],
	[
		rehypeAutolinkHeadings,
		{
			behavior: "append",
			properties: {
				className: ["anchor"],
			},
			content: {
				type: "element",
				tagName: "span",
				properties: {
					className: ["anchor-icon"],
					"data-pagefind-ignore": true,
				},
				children: [
					{
						type: "text",
						value: "#",
					},
				],
			},
		},
	],
	// 图片通用增强（w-N% 宽度 / 标题图注 / 惰性加载）：殿后执行，
	// 确保 :::grid 等组件已渲染出跳过类名
	[
		rehypeMarkdownImages,
		{
			noReferrerDomains: siteConfig.imageOptimization?.noReferrerDomains ?? [],
		},
	],
	rehypeResponsiveTables,
	rehypeMermaidFallback,
];

/**
 * Build the processor, with the Markdown plugins a project's plugin scripts
 * registered (`docs/plugin-scripts.md`) inserted at their anchors.
 *
 * Without scripts the chains are `siteRemarkPlugins` and `siteRehypePlugins`
 * themselves. The default argument reads what the integration published, so
 * `siteMarkdownProcessor` below matches the processor Astro renders content
 * with; the integration passes its extensions explicitly.
 */
export function createSiteMarkdownProcessor(
	extensions = readMarkdownExtensions(),
) {
	return unified(
		extendMarkdownPlugins(
			{
				remarkPlugins: siteRemarkPlugins,
				rehypePlugins: siteRehypePlugins,
				directive: remarkDirective,
				probes: remarkFeatureProbes,
				components: rehypeComponents,
			},
			extensions,
		),
	);
}

/**
 * 站点统一 markdown 处理器（单一事实来源）。
 * astro.config.mjs 的 `markdown.processor` 与构建期离线渲染
 * （如动态页正文 → HTML 字符串）共用同一条 remark/rehype 插件链，
 * 避免两处配置漂移。
 */
export const siteMarkdownProcessor = createSiteMarkdownProcessor();
