import { defineCollection } from "astro:content";
import type { CollectionConfig } from "astro/content/config";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Keep the concrete Zod shapes when emitting declarations one file at a time.
// A generic ZodType would hide schema.shape and the input types before defaults.
type WithDefault<T extends z.ZodType> = z.ZodDefault<z.ZodOptional<T>>;
type DefaultText = WithDefault<z.ZodString>;
type DefaultFlag = WithDefault<z.ZodBoolean>;
type Tags = WithDefault<z.ZodArray<z.ZodString>>;
type PostLicense = z.ZodUnion<
	readonly [
		z.ZodLiteral<false>,
		z.ZodObject<{ author: DefaultText; name: DefaultText; url: DefaultText }>,
	]
>;
type PostPassword = z.ZodPipe<
	z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>,
	z.ZodTransform<string, string | number>
>;
type PostFields = {
	title: z.ZodString;
	published: z.ZodDate;
	publishedAt: z.ZodOptional<z.ZodDate>;
	updated: z.ZodOptional<z.ZodDate>;
	updatedAt: z.ZodOptional<z.ZodDate>;
	pinned: DefaultFlag;
	draft: DefaultFlag;
	comment: DefaultFlag;
	description: DefaultText;
	image: DefaultText;
	tags: Tags;
	category: z.ZodDefault<z.ZodNullable<z.ZodOptional<z.ZodString>>>;
	series: z.ZodPipe<DefaultText, z.ZodTransform<string, string>>;
	seriesOrder: z.ZodOptional<z.ZodNumber>;
	lang: DefaultText;
	license: z.ZodOptional<PostLicense>;
	encrypted: DefaultFlag;
	password: z.ZodOptional<PostPassword>;
	passwordHint: DefaultText;
	hideHomeContent: DefaultFlag;
	alias: z.ZodOptional<z.ZodString>;
	permalink: z.ZodOptional<z.ZodString>;
	prevUrl: z.ZodOptional<z.ZodString>;
	nextUrl: z.ZodOptional<z.ZodString>;
	prevTitle: z.ZodDefault<z.ZodString>;
	prevSlug: z.ZodDefault<z.ZodString>;
	nextTitle: z.ZodDefault<z.ZodString>;
	nextSlug: z.ZodDefault<z.ZodString>;
};
type MomentFields = {
	published: z.ZodDate;
	pinned: DefaultFlag;
	location: DefaultText;
	mood: DefaultText;
	tags: Tags;
	images: WithDefault<
		z.ZodArray<z.ZodObject<{ src: z.ZodString; alt: DefaultText }>>
	>;
	draft: DefaultFlag;
};
type SeriesFields = {
	title: z.ZodString;
	status: WithDefault<
		z.ZodEnum<{ ongoing: "ongoing"; completed: "completed" }>
	>;
	defaultCategory: DefaultText;
};

/**
 * Post schema — used by both source repo (inline) and package mode users
 * (inline in their `src/content.config.ts`).
 */
export const postSchema: z.ZodObject<PostFields> = z.object({
	title: z.string(),
	published: z.date(),
	publishedAt: z.date().optional(),
	updated: z.date().optional(),
	updatedAt: z.date().optional(),
	pinned: z.boolean().optional().default(false),
	draft: z.boolean().optional().default(false),
	comment: z.boolean().optional().default(true),
	description: z.string().trim().optional().default(""),
	image: z.string().optional().default(""),
	tags: z.array(z.string()).optional().default([]),
	category: z.string().optional().nullable().default(""),
	/** Series slug the post belongs to (empty = none; single series per post). */
	series: z
		.string()
		.optional()
		.default("")
		.transform((value) => value.trim()),
	/** Position inside the series; falls back to publication order when absent. */
	seriesOrder: z.number().int().optional(),
	lang: z.string().optional().default(""),

	/**
	 * Per-post license override (for reprints). `false` hides the license card
	 * on that post; an object replaces author/name/url, and any omitted field
	 * falls back to the site `licenseConfig`.
	 */
	license: z
		.union([
			z.literal(false),
			z.object({
				author: z.string().optional().default(""),
				name: z.string().optional().default(""),
				url: z.string().optional().default(""),
			}),
		])
		.optional(),

	/* Post encryption */
	encrypted: z.boolean().optional().default(false),
	password: z
		.union([z.string(), z.number()])
		.transform((v) => String(v))
		.optional(),
	passwordHint: z.string().optional().default(""),
	hideHomeContent: z.boolean().optional().default(true),

	/* Post alias & custom permalink */
	alias: z.string().optional(),
	permalink: z.string().optional(),

	/* For internal use */
	prevUrl: z.string().optional(),
	nextUrl: z.string().optional(),
	prevTitle: z.string().default(""),
	prevSlug: z.string().default(""),
	nextTitle: z.string().default(""),
	nextSlug: z.string().default(""),
});

/** Schema for the short-form "moments" timeline. */
export const momentSchema: z.ZodObject<MomentFields> = z.object({
	published: z.date(),
	pinned: z.boolean().optional().default(false),
	location: z.string().optional().default(""),
	/** Mood icon (Iconify name, e.g. `material-symbols:sentiment-excited-outline-rounded`). */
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
	draft: z.boolean().optional().default(false),
});

/** Schema for free-form spec pages (currently just `about.md`). */
export const specSchema: z.ZodObject<Record<never, never>> = z.object({});

/**
 * Schema for series entities. Each entry is one series; the Markdown body is
 * the optional overview rendered on the series page.
 */
export const seriesSchema: z.ZodObject<SeriesFields> = z.object({
	title: z.string(),
	status: z.enum(["ongoing", "completed"]).optional().default("ongoing"),
	defaultCategory: z.string().optional().default(""),
});

type CollectionSchemas = {
	posts: typeof postSchema;
	moments: typeof momentSchema;
	spec: typeof specSchema;
	series: typeof seriesSchema;
};

/** Shared by the inline theme schemas and the package collection helper. */
export type ThemeCollections = {
	readonly [K in keyof CollectionSchemas]: CollectionConfig<
		CollectionSchemas[K],
		ReturnType<typeof glob>
	>;
};

/**
 * Helper to create a collection definition with the standard glob loader.
 * Package mode users can import this if they need custom paths.
 */
export function createCollection(
	key: keyof CollectionSchemas,
	base: string,
): CollectionConfig<
	CollectionSchemas[keyof CollectionSchemas],
	ReturnType<typeof glob>
> {
	const loaders = {
		posts: glob({ base: `${base}/posts`, pattern: "**/*.{md,mdx}" }),
		moments: glob({ base: `${base}/moments`, pattern: "**/*.md" }),
		spec: glob({ base: `${base}/spec`, pattern: "**/*.{md,mdx}" }),
		series: glob({ base: `${base}/series`, pattern: "**/*.md" }),
	};
	const schemas: CollectionSchemas = {
		posts: postSchema,
		moments: momentSchema,
		spec: specSchema,
		series: seriesSchema,
	};
	return defineCollection({
		loader: loaders[key],
		schema: schemas[key],
	});
}
