/**
 * What the magazine on /archive/ is told about the blog: which issues there are, and for each issue its articles with
 * their opening pages. The articles' texts are not in here. The reader fetches the articles' own pages when an issue
 * is opened, so nothing exists twice.
 */
import { SECTIONS, SECTION_SLUGS, SITE } from '../site.config';
import { MAGAZINE } from '../magazine.config';
import { isoDate } from './format';
import { getIssues, type Issue } from './issues';
import { openingOf, quotesOf, sized } from './openings';
import { postUrl, readingTime, sectionOf, type Post } from './posts';
import { keepsSuspense } from './teaser';

export const issueUrl = (no: number) => `/magazine/no-${no}.json`;
export const coverUrl = (no: number) => `/magazine/no-${no}.webp`;

/** One article as the magazine knows it before its text is there. */
async function article(post: Post) {
  const section = sectionOf(post);
  const r = post.data.ranking;
  return {
    id: post.id,
    url: postUrl(post),
    title: post.data.title,
    dek: post.data.description,
    date: isoDate(post.data.date),
    section,
    minutes: readingTime(post),
    /** A countdown that builds suspense: its first places are never given away before the reader gets there. */
    secret: r?.format === 'countdown' && keepsSuspense(r),
    places: r?.format === 'countdown' ? r.items.length : undefined,
    opening: await openingOf(post),
    ...quotesOf(post),
  };
}

export async function issueData(issue: Issue, all: Issue[]) {
  const at = all.indexOf(issue);
  const older = all[at + 1];
  const newer = all[at - 1];
  const adverts = await Promise.all(
    MAGAZINE.adverts
      .filter((ad) => ad.issues.includes(issue.no))
      .map(async ({ title, text, link, image, imageAlt }) => ({ title, text, link, picture: await sized(image, imageAlt) })),
  );
  return {
    no: issue.no,
    title: issue.title,
    articles: await Promise.all(issue.posts.map(article)),
    adverts,
    older: older && { no: older.no, title: older.title },
    newer: newer && { no: newer.no, title: newer.title },
    /** Articles from the issue before, for a page that would otherwise stay empty. */
    earlier: (older?.posts ?? []).slice(0, 3).map((p) => ({ id: p.id, url: postUrl(p), title: p.data.title, dek: p.data.description, section: sectionOf(p), no: older!.no })),
  };
}

/** What the archive page itself needs: the blog, the sections and every issue in a line. */
export async function magazineData() {
  const issues = await getIssues();
  return {
    issues,
    site: {
      name: SITE.name,
      tagline: SITE.tagline,
      description: SITE.description,
      locale: SITE.locale,
      /** "my-blog.com", for the back cover */
      host: import.meta.env.SITE ? new URL(import.meta.env.SITE).host : SITE.name,
      welcome: MAGAZINE.welcome,
      goodbye: MAGAZINE.goodbye,
      sections: Object.fromEntries(SECTION_SLUGS.map((s) => [s, { title: SECTIONS[s].title, look: SECTIONS[s].look, light: SECTIONS[s].color.light, dark: SECTIONS[s].color.dark }])),
      issues: issues.map((i) => ({ no: i.no, title: i.title, count: i.posts.length, cover: coverUrl(i.no), data: issueUrl(i.no) })),
      /** Which issue an article is in, by its address. */
      where: Object.fromEntries(issues.flatMap((i) => i.posts.map((p) => [p.id, i.no]))),
    },
  };
}

export type IssueData = Awaited<ReturnType<typeof issueData>>;
export type SiteData = Awaited<ReturnType<typeof magazineData>>['site'];
