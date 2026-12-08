import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE, SECTIONS } from '../site.config';
import { getPosts, postUrl, sectionOf } from '../lib/posts';

export async function GET(context: APIContext) {
  const posts = await getPosts();
  return rss({
    title: SITE.name,
    description: SITE.description,
    site: context.site!,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: postUrl(p),
      categories: [SECTIONS[sectionOf(p)].title, ...p.data.tags],
    })),
  });
}
