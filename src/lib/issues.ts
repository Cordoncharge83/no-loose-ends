/**
 * Which articles are bound into which issue of the magazine (/archive/).
 *
 * One issue a month, and a thin month is joined with the next one (`articlesPerIssue` in src/magazine.config.ts).
 * Counting starts with the oldest post, so an issue that is finished never changes when you publish something new.
 */
import { getPosts, type Post } from './posts';
import { SITE } from '../site.config';
import { MAGAZINE } from '../magazine.config';

export interface Issue {
  /** 1 is the oldest. */
  no: number;
  /** "December 2026", "October–November 2026" */
  title: string;
  /** Newest first. */
  posts: Post[];
}

/** "2026-10" and "2026-11" -> "October–November 2026" */
function monthsTitle(first: string, last: string): string {
  const name = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString(SITE.locale, { month: 'long', timeZone: 'UTC' });
  const year = (key: string) => key.slice(0, 4);
  if (first === last) return `${name(first)} ${year(first)}`;
  if (year(first) === year(last)) return `${name(first)}–${name(last)} ${year(first)}`;
  return `${name(first)} ${year(first)} – ${name(last)} ${year(last)}`;
}

/** The grouping itself: dates (newest first) in, groups out (oldest first). Kept apart so that it can be tested. */
export function bind<T>(items: T[], dateOf: (item: T) => Date, enough: number): { first: string; last: string; items: T[] }[] {
  const byMonth = new Map<string, T[]>();
  for (const item of items) {
    const key = dateOf(item).toISOString().slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), item]);
  }
  const issues: { first: string; last: string; items: T[] }[] = [];
  for (const key of [...byMonth.keys()].sort()) {
    const open = issues.at(-1);
    if (open && open.items.length < enough) {
      open.last = key;
      open.items = [...byMonth.get(key)!, ...open.items];
    } else {
      issues.push({ first: key, last: key, items: byMonth.get(key)! });
    }
  }
  return issues;
}

/** All issues, newest first. */
export async function getIssues(): Promise<Issue[]> {
  const bound = bind(await getPosts(), (p) => p.data.date, Math.max(1, MAGAZINE.articlesPerIssue));
  return bound.map((b, i) => ({ no: i + 1, title: monthsTitle(b.first, b.last), posts: b.items })).reverse();
}
