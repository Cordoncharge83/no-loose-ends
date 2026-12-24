import { getCollection, type CollectionEntry } from 'astro:content';
import { SECTIONS, SECTION_SLUGS, type SectionSlug } from '../site.config';
import { withoutPlaces } from './tierlists.mjs';

export type Post = CollectionEntry<'posts'>;

/** "rankings/best-sitcoms" -> "rankings" */
export function sectionOf(post: Post): SectionSlug {
  const section = post.id.split('/')[0];
  if (!(section in SECTIONS)) {
    throw new Error(
      `Post "${post.id}" is in an unknown section folder "${section}". ` +
        `Move it into one of: ${SECTION_SLUGS.join(', ')} (or add the section in src/site.config.ts).`,
    );
  }
  return section as SectionSlug;
}

/** "rankings/best-sitcoms" -> "best-sitcoms" */
export function slugOf(post: Post): string {
  return post.id.split('/').slice(1).join('/');
}

export function postUrl(post: Post): string {
  return `/${sectionOf(post)}/${slugOf(post)}/`;
}

/** All publishable posts, newest first. Drafts are included only in dev. */
export async function getPosts(section?: SectionSlug): Promise<Post[]> {
  const all = await getCollection('posts', (p) => (import.meta.env.PROD ? !p.data.draft : true));
  for (const p of all) {
    sectionOf(p); // fail the build loudly on a misplaced post
    if (!slugOf(p)) {
      throw new Error(
        `Post "${p.id}" has no URL slug. Rename the file (the filename is the URL), and don't name it index.md(x).`,
      );
    }
  }
  return all
    .filter((p) => !section || sectionOf(p) === section)
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Every tier list of a post: the ones in its text, then the one after it. */
export function tierListsOf(post: Post) {
  const { ranking, tierlists } = post.data;
  return [...tierlists, ...(ranking?.format === 'tiers' ? [ranking] : [])];
}

/** 'countdown', 'tiers', or nothing for a post without a ranking. */
export function rankingFormat(post: Post): 'countdown' | 'tiers' | undefined {
  return post.data.ranking?.format ?? (tierListsOf(post).length ? 'tiers' : undefined);
}

/** What a post with a ranking is called next to its section: "Top 10", "Tier list", "3 tier lists". */
export function rankingName(post: Post, countdown = (places: number) => `Top ${places}`): string | undefined {
  const { ranking } = post.data;
  if (ranking?.format === 'countdown') return countdown(ranking.items.length);
  const lists = tierListsOf(post).length;
  return lists > 1 ? `${lists} tier lists` : lists ? 'Tier list' : undefined;
}

/** Approximate word count, including ranking entries. Code counts lightly. */
export function wordCount(post: Post): number {
  const body = withoutPlaces(post.body ?? '');
  const text = body
    .replace(/```[\s\S]*?```/g, (code) => 'w '.repeat(Math.ceil(code.length / 12)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`\[\]()!]/g, ' ');
  let words = text.split(/\s+/).filter(Boolean).length;
  const r = post.data.ranking;
  if (r?.format === 'countdown') {
    words += r.items.reduce((n, i) => n + `${i.title} ${i.verdict} ${i.note ?? ''}`.split(/\s+/).length, 0);
  }
  for (const list of tierListsOf(post)) words += list.tiers.reduce((n, t) => n + t.items.length * 4, 0);
  return words;
}

export function readingTime(post: Post): number {
  return Math.max(1, Math.round(wordCount(post) / 230));
}

export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // drop accents: "café" -> "cafe"
    .replace(/\+/g, ' plus ') // so C++ and C don't collide
    .replace(/#/g, ' sharp ') // ...nor C# and C
    .replace(/[^\p{L}\p{N}]+/gu, '-') // keep letters in any script
    .replace(/^-|-$/g, '');
}

/** Map of tag slug -> { label, posts } across all published posts. */
export async function getTags() {
  const tags = new Map<string, { label: string; posts: Post[] }>();
  for (const post of await getPosts()) {
    // One entry per distinct slug per post, so "TV" and "tv" on the same post don't list it twice.
    for (const [slug, label] of new Map(post.data.tags.map((t) => [tagSlug(t), t]))) {
      if (!slug) continue;
      const entry = tags.get(slug) ?? { label, posts: [] };
      entry.posts.push(post);
      tags.set(slug, entry);
    }
  }
  return tags;
}

/** Up to `n` posts related to `post`: shared tags first, then same section. */
export async function relatedPosts(post: Post, n = 3): Promise<Post[]> {
  const mine = new Set(post.data.tags.map(tagSlug).filter(Boolean));
  const section = sectionOf(post);
  return (await getPosts())
    .filter((p) => p.id !== post.id)
    .map((p) => ({
      p,
      score:
        [...new Set(p.data.tags.map(tagSlug))].filter((t) => mine.has(t)).length * 2 + (sectionOf(p) === section ? 1 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.p.data.date.valueOf() - a.p.data.date.valueOf())
    .slice(0, n)
    .map((x) => x.p);
}
