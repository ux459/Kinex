import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { pagesSchema, postSchema, seriesSchema, specSchema } from "@kinex/theme/content-post/schema.ts";
import { momentSchema } from "@kinex/theme/content-moment/schema.ts";

export { pagesSchema, postSchema, momentSchema, specSchema, seriesSchema };

/**
 * Helper to create a collection definition with the standard glob loader.
 * Package mode users can import this if they need custom paths.
 */
export function createCollection(
	key: "posts" | "pages" | "moments" | "spec" | "series",
	base: string,
): ReturnType<typeof defineCollection> {
	const loaders = {
		posts: glob({ base: `${base}/posts`, pattern: "**/*.{md,mdx}" }),
		pages: glob({ base: `${base}/pages`, pattern: "**/*.{md,mdx}" }),
		moments: glob({ base: `${base}/moments`, pattern: "**/*.md" }),
		spec: glob({ base: `${base}/spec`, pattern: "**/*.{md,mdx}" }),
		series: glob({ base: `${base}/series`, pattern: "**/*.md" }),
	};
	const schemas: Record<string, z.ZodType> = {
		posts: postSchema,
		pages: pagesSchema,
		moments: momentSchema,
		spec: specSchema,
		series: seriesSchema,
	};
	return defineCollection({
		loader: loaders[key],
		schema: schemas[key] as never,
	});
}
