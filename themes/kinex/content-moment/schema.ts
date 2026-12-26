import { z } from "astro/zod";

/** Moment image frontmatter. */
export interface MomentImageFrontmatter {
	src: string;
	alt: string;
}

/** Resolved moment frontmatter. */
export interface MomentFrontmatter {
	published: Date;
	pinned: boolean;
	location: string;
	mood: string;
	tags: string[];
	images: MomentImageFrontmatter[];
	encrypted: boolean;
	password?: string;
	passwordHint: string;
	draft: boolean;
}

/** Moment frontmatter schema, owned by the `content-moment` theme plugin. */
export const momentSchema: z.ZodType<MomentFrontmatter> = z.object({
	published: z.date(),
	pinned: z.boolean().optional().default(false),
	location: z.string().optional().default(""),
	mood: z.string().optional().default(""),
	tags: z.array(z.string()).optional().default([]),
	images: z
		.array(
			z.object({
				src: z.string(),
				alt: z.string().optional().default(""),
			}),
		)
		.optional()
		.default([]),
	encrypted: z.boolean().optional().default(false),
	password: z
		.union([z.string(), z.number()])
		.transform((value) => String(value))
		.optional(),
	passwordHint: z.string().optional().default(""),
	draft: z.boolean().optional().default(false),
});
