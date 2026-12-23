/**
 * Share pictures (see src/lib/share-card.mjs), drawn at build time:
 *   /og/site.png                      the front page and every page that isn't a post or a section
 *   /og/sections/<section>.png        each section's page
 *   /og/posts/<section>/<slug>.png    each post without a cover picture (one with a cover shares the cover)
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { SITE, SECTIONS, SECTION_SLUGS, type SectionSlug } from '../../site.config';
import { getPosts, sectionOf, slugOf } from '../../lib/posts';
import { postCard, sectionCard, siteCard } from '../../lib/share-card.mjs';

type Card =
  | { kind: 'site' }
  | { kind: 'section'; section: SectionSlug }
  | { kind: 'post'; section: SectionSlug; title: string; label: string };

export const getStaticPaths = (async () => {
  const posts = await getPosts();
  const cards: { params: { card: string }; props: Card }[] = [
    { params: { card: 'site' }, props: { kind: 'site' } },
    ...SECTION_SLUGS.map((section) => ({ params: { card: `sections/${section}` }, props: { kind: 'section' as const, section } })),
  ];
  for (const post of posts.filter((p) => !p.data.cover)) {
    const section = sectionOf(post);
    const r = post.data.ranking;
    const kind = r ? (r.format === 'tiers' ? 'Tier list' : `Top ${r.items.length}`) : undefined;
    cards.push({
      params: { card: `posts/${section}/${slugOf(post)}` },
      props: { kind: 'post', section, title: post.data.title, label: [SECTIONS[section].title, kind].filter(Boolean).join(' · ') },
    });
  }
  return cards;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props, site }) => {
  const card = props as Card;
  const host = site?.host ?? 'localhost';
  let image: Buffer;
  if (card.kind === 'site') {
    image = await siteCard({ tagline: SITE.tagline, host, sections: SECTION_SLUGS.map((s) => ({ title: SECTIONS[s].title, color: SECTIONS[s].color.light })) });
  } else {
    const s = SECTIONS[card.section];
    const common = { look: s.look, color: s.color.light, host };
    image = card.kind === 'section'
      ? await sectionCard({ ...common, title: s.title, kicker: s.kicker, blurb: s.blurb })
      : await postCard({ ...common, title: card.title, label: card.label });
  }
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
};
