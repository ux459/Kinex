import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { pagesSchema, postSchema, seriesSchema, specSchema } from "@kinex/theme/content-post/schema.ts";
import { momentSchema } from "@kinex/theme/content-moment/schema.ts";

// Collections are assembled by the project root from the schemas exported by
// theme content plugins; loaders always point at the project's `content/`.
const postsCollection = defineCollection({
	loader: glob({ base: "./content/posts", pattern: "**/*.{md,mdx}" }),
	schema: postSchema,
});

const specCollection = defineCollection({
	loader: glob({ base: "./content/spec", pattern: "**/*.{md,mdx}" }),
	schema: specSchema,
});

const pagesCollection = defineCollection({
	loader: glob({ base: "./content/pages", pattern: "**/*.{md,mdx}" }),
	schema: pagesSchema,
});

const seriesCollection = defineCollection({
	loader: glob({ base: "./content/series", pattern: "**/*.md" }),
	schema: seriesSchema,
});

const momentsCollection = defineCollection({
	loader: glob({ base: "./content/moments", pattern: "**/*.md" }),
	schema: momentSchema,
});

export const collections = {
	posts: postsCollection,
	pages: pagesCollection,
	spec: specCollection,
	series: seriesCollection,
	moments: momentsCollection,
} as const;
