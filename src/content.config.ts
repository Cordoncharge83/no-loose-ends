import { defineCollection, type ImageFunction } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { STYLES } from './magazine/styles.js';

/** Text that YAML might read as a number (a year like 2007, a film called 1917). */
const text = z.union([z.string(), z.number()]).transform(String);

/**
 * The ranking schemas take Astro's `image()` helper, so each entry can have its own picture (a poster, a cover):
 * a path relative to the post, e.g. ./images/my-post/the-office.jpg. It is resized and optimised like any image.
 */
function tierListFields(image: ImageFunction) {
  const tierItem = z.union([
    text,
    z
      .object({
        /** Can be left out when there's a picture: the tile is then just the picture. */
        title: text.optional(),
        note: z.string().optional(),
        /** Optional picture: the item becomes a poster tile. */
        image: image().optional(),
        /** For a picture without a title: what's in it, for people who can't see it. */
        alt: z.string().optional(),
      })
      .refine((i) => i.title?.trim() || i.image, { message: 'An item in a tier needs a `title` or an `image` (or both).' }),
  ]);
  return {
    /** Optional name of the whole list, on top of it. */
    title: text.optional(),
    tiers: z
      .array(
        z.object({
          tier: text, // "S", "A", "B" ... or a word or phrase ("Worth the money"): TierList sizes it to fit
          label: z.string().optional(), // e.g. "Perfect television"
          items: z.array(tierItem),
        }),
      )
      .min(1),
    honourable: z.array(text).optional(),
  };
}

function rankingSchema(image: ImageFunction) {
  /** One entry in a countdown ranking. List them best-first (#1 at the top of the file). */
  const rankedItem = z.object({
    title: text,
    /** e.g. a year, "2005–2013", or "S1–S4" */
    meta: text.optional(),
    /** Your one-line verdict. */
    verdict: z.string(),
    /** Optional write-up under the verdict, as long as you like: blank lines make paragraphs; **bold**, *italic*
     *  and [links](https://…) work (see src/lib/writeup.ts). */
    note: z.string().optional(),
    /** Optional score, e.g. 9.5 — displayed as "9.5/10". */
    score: z.number().min(0).max(10).optional(),
    /** Optional picture shown next to the entry, e.g. a poster. */
    image: image().optional(),
  });

  return z.discriminatedUnion('format', [
    z.object({
      format: z.literal('countdown'),
      /** "countdown" reveals from last to #1; "top-down" starts at #1. */
      order: z.enum(['countdown', 'top-down']).default('countdown'),
      /** "classic": posters beside the text. "cinematic": big wide pictures with the rank and title laid over them. */
      style: z.enum(['classic', 'cinematic']).default('classic'),
      items: z.array(rankedItem).min(1),
      honourable: z.array(text).optional(),
    }),
    z.object({ format: z.literal('tiers'), ...tierListFields(image) }),
  ]);
}

/**
 * The page a post opens with in the magazine (/archive/). Leave it out and the post gets one that suits it.
 *   opener: blueprint
 *   opener: { style: still, variant: 3 }                         another drawing
 *   opener: { style: poster, image: ./images/my-post/a.jpg, imageAlt: What is in it }
 */
function openerSchema(image: ImageFunction) {
  const names = Object.keys(STYLES) as (keyof typeof STYLES)[];
  const wanted = `Write one of: ${names.join(', ')}. For example \`opener: ${names[0]}\`.`;
  return z.preprocess(
    (value) => (typeof value === 'string' ? { style: value } : value),
    z
      .object(
        {
          style: z.enum(names, { error: `There is no opening page with this name. ${wanted}` }),
          /** Which drawing (tactics, blueprint, still). Any whole number from 1. */
          variant: z.number().int().positive().optional(),
          /** For `poster`: a picture of your own. Without it the post's cover is used. */
          image: image().optional(),
          imageAlt: z.string().optional(),
        },
        { error: wanted },
      )
      .refine((o) => !o.image || o.imageAlt?.trim(), {
        message: 'The `opener` has an `image` but no `imageAlt`. Add a short description of the picture.',
        path: ['imageAlt'],
      }),
  );
}

const posts = defineCollection({
  // Posts live in src/content/posts/<section>/<slug>.md(x).
  // The folder decides the section; the filename decides the URL.
  loader: glob({ base: './src/content/posts', pattern: '**/[^_]*.{md,mdx}' }),
  schema: ({ image }) =>
    z
      .object({
    title: z.string(),
    /** The standfirst: one or two sentences under the headline. */
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(text).default([]),
    /** Drafts show up in `npm run dev` but never in the built site. */
    draft: z.boolean().default(false),
    /** Featured posts are preferred for the lead slot on the front page. */
    featured: z.boolean().default(false),
    /** A line pulled from the post, shown big on the front page when it leads. */
    pullquote: z.string().optional(),
    /** The post's countdown or tier list. It comes after the text. */
    ranking: rankingSchema(image).optional(),
    /** Tier lists in the text, as many as you like. [[tier list 1]] on a line of its own is the place of the first one. */
    tierlists: z.array(z.object(tierListFields(image))).default([]),
    /** A cover image, path relative to the post file, e.g. ./images/my-cover.jpg */
    cover: image().optional(),
    /** Describe the cover for people who can't see it. Required when there's a cover. */
    coverAlt: z.string().optional(),
    /** The post's opening page in the magazine (/archive/), see openerSchema above. */
    opener: openerSchema(image).optional(),
      })
      .refine((d) => !d.cover || (d.coverAlt && d.coverAlt.trim()), {
        message: 'This post has a `cover` but no `coverAlt`. Add a short description of the image.',
        path: ['coverAlt'],
      }),
});

export const collections = { posts };
