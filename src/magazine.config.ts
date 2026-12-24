/**
 * The magazine on /archive/: everything you've published, bound into issues to leaf through.
 * It makes itself from your posts. These are the few things you can choose.
 */
import type { ImageMetadata } from 'astro';
import { SITE } from './site.config';
import woodland from './magazine/art/woodland-ad.webp';

export interface Advert {
  /** The numbers of the issues it is printed in. */
  issues: number[];
  /** A line break in the title starts a new line. */
  title: string;
  /** One or two short lines under the picture. */
  text: string;
  /** An upright picture for the whole page (3:4, for example 1440 × 1920), dark at the top where the title stands. */
  image: ImageMetadata;
  imageAlt: string;
  /** Where the page leads: one of your posts, or any address. */
  link: string;
}

export const MAGAZINE = {
  /**
   * There is one issue a month. A month with fewer articles than this is bound together with the next one, so that an
   * issue is always worth picking up. Only the newest issue can be thinner, and only the newest one still grows.
   */
  articlesPerIssue: 3,

  /** The first page inside: who is talking. */
  welcome: `${SITE.name} is my corner of the internet: a small magazine with an editorial staff of one.`,

  /** The last words of every issue, after "That's No. 2." */
  goodbye: 'No loose ends.',

  /** Adverts for your own things. Each stands on a page of its own between two articles. */
  adverts: [
    {
      issues: [2],
      title: 'Visit the\nWoodland Village',
      text: 'A portfolio usually asks people to scroll.\nThis one asks them to walk.',
      image: woodland,
      imageAlt: 'A travel poster: a small hooded traveler walks a winding, lamplit path towards a glowing timbered tavern, with a tower in front of the full moon.',
      link: '/tech/woodland-village/',
    },
  ] as Advert[],
};
