import { z } from "astro/zod";

export interface PostLicense {
	enable?: boolean;
	name?: string;
	url?: string;
	author?: string | { name?: string; url?: string };
	source?: string;
}

/** Resolved post frontmatter. */
export interface PostFrontmatter {
	title: string;
	published: Date;
	publishedAt?: Date;
	updated?: Date;
	updatedAt?: Date;
	pinned: boolean;
	draft: boolean;
	hidden: boolean;
	comment: boolean;
	description: string;
	image: string;
	tags: string[];
	category: string | null;
	series: string;
	seriesOrder?: number;
	lang: string;
	license?: string | PostLicense;
	encrypted: boolean;
	password?: string;
	passwordHint: string;
	hideHomeContent: boolean;
	alias?: string;
	permalink?: string;
}

/** Post frontmatter schema, owned by the `content-post` theme plugin. */
export const postSchema: z.ZodType<PostFrontmatter> = z.object({
	title: z.string(),
	published: z.date(),
	publishedAt: z.date().optional(),
	updated: z.date().optional(),
	updatedAt: z.date().optional(),
	pinned: z.boolean().optional().default(false),
	draft: z.boolean().optional().default(false),
	hidden: z.boolean().optional().default(false),
	comment: z.boolean().optional().default(true),
	description: z.string().optional().default(""),
	image: z.string().optional().default(""),
	tags: z.array(z.string()).optional().default([]),
	category: z.string().optional().nullable().default(""),
	series: z
		.string()
		.optional()
		.default("")
		.transform((value) => value.trim()),
	seriesOrder: z.number().int().optional(),
	lang: z.string().optional().default(""),
	license: z
		.union([
			z.string(),
			z.object({
				enable: z.boolean().optional(),
				name: z.string().optional(),
				url: z.string().optional(),
				author: z
					.union([
						z.string(),
						z.object({
							name: z.string().optional(),
							url: z.string().optional(),
						}),
					])
					.optional(),
				source: z.string().optional(),
			}),
		])
		.optional(),
	encrypted: z.boolean().optional().default(false),
	password: z
		.union([z.string(), z.number()])
		.transform((v) => String(v))
		.optional(),
	passwordHint: z.string().optional().default(""),
	hideHomeContent: z.boolean().optional().default(true),
	alias: z.string().optional(),
	permalink: z.string().optional(),
});

/** Spec pages schema. */
export type SpecFrontmatter = Record<string, never>;

export const specSchema: z.ZodType<SpecFrontmatter> = z.object({});

/** Standalone page frontmatter. */
export interface PageFrontmatter {
	title: string;
	updated?: Date;
}

/** Standalone page schema. */
export const pagesSchema: z.ZodType<PageFrontmatter> = z.object({
	title: z.string(),
	updated: z.date().optional(),
});

/** Series entity frontmatter. */
export interface SeriesFrontmatter {
	title: string;
	status: "ongoing" | "completed";
	defaultCategory: string;
}

/** Series entity schema. */
export const seriesSchema: z.ZodType<SeriesFrontmatter> = z.object({
	title: z.string(),
	status: z.enum(["ongoing", "completed"]).optional().default("ongoing"),
	defaultCategory: z.string().optional().default(""),
});
