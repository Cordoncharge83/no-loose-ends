/**
 * What a countdown ranking may show outside its own post (the front page's Charts strip, a cover).
 *
 * A countdown read worst-to-best (`order: countdown`, the default) builds suspense, so the podium stays hidden: the
 * teaser shows how the countdown starts (its lowest ranks) and blacks out #3, #2 and #1. A top-down ranking starts at
 * #1 anyway, so its teaser is simply the top of the list.
 */
import type { Post } from './posts';

type Ranking = NonNullable<Post['data']['ranking']>;
type Countdown = Extract<Ranking, { format: 'countdown' }>;
type Item = Countdown['items'][number];

export type TeaserRow =
  | { kind: 'shown'; rank: number; item: Item }
  | { kind: 'hidden'; rank: number }
  | { kind: 'gap' };

/** How many places at the top stay hidden in a countdown. */
export const PODIUM = 3;

export function keepsSuspense(r: Countdown): boolean {
  return r.order !== 'top-down';
}

/** At most `max` ranked rows (plus a gap marker when ranks are skipped), in the order the post reveals them. */
export function countdownTeaser(r: Countdown, max = 5): TeaserRow[] {
  const items = r.items;
  if (!keepsSuspense(r)) {
    return items.slice(0, max).map((item, i) => ({ kind: 'shown', rank: i + 1, item }));
  }
  const hidden = Math.min(PODIUM, items.length, max);
  const openers = Math.min(max - hidden, items.length - hidden);
  const rows: TeaserRow[] = [];
  for (let rank = items.length; rank > items.length - openers; rank--) {
    rows.push({ kind: 'shown', rank, item: items[rank - 1] });
  }
  if (openers > 0 && items.length - openers > hidden) rows.push({ kind: 'gap' });
  for (let rank = hidden; rank >= 1; rank--) rows.push({ kind: 'hidden', rank });
  return rows;
}

/** A believable, varied width for a blacked-out title, so the bars don't all look the same. */
export function barWidth(rank: number): string {
  return `${[58, 72, 46, 64, 52][rank % 5]}%`;
}
