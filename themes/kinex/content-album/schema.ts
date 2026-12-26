import { z } from "astro/zod";

/** Album image record. */
export interface AlbumImage {
	src: string;
	alt: string;
}

/** Resolved album record. */
export interface AlbumRecord {
	title: string;
	cover: string;
	date?: Date;
	description: string;
	images: AlbumImage[];
}

/** Schema describing an album record managed by the album feature/content plugin. */
export const albumSchema: z.ZodType<AlbumRecord> = z.object({
	title: z.string(),
	cover: z.string().optional().default(""),
	date: z.date().optional(),
	description: z.string().optional().default(""),
	images: z
		.array(
			z.object({
				src: z.string(),
				alt: z.string().optional().default(""),
			}),
		)
		.optional()
		.default([]),
});
