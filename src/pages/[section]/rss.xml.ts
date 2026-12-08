import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE, SECTIONS, SECTION_SLUGS, type SectionSlug } from '../../site.config';
import { getPosts, postUrl } from '../../lib/posts';

export function getStaticPaths() {
  return SECTION_SLUGS.map((section) => ({ params: { section } }));
}

export async function GET(context: APIContext) {
  const section = context.params.section as SectionSlug;
  const posts = await getPosts(section);
  return rss({
    title: `${SITE.name}: ${SECTIONS[section].title}`,
    description: SECTIONS[section].blurb,
    site: new URL(`/${section}/`, context.site!),
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: postUrl(p),
      categories: p.data.tags,
    })),
  });
}
