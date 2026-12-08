/**
 * Everything about the blog's identity lives here.
 * Change `name` and the whole site follows (masthead, titles, footer, RSS).
 */
export const SITE = {
  name: 'No Loose Ends',
  tagline: 'Rankings, projects & passing thoughts.',
  description:
    'A personal magazine of rankings, technical write-ups of my projects, and whatever else I feel like writing about.',
  author: 'Your Name',
  // Optional links shown in the footer / about page. Remove any you don't use.
  links: {
    github: 'https://github.com/your-handle',
    email: 'mailto:you@example.com',
  },
  // Used for the "Vol." line on the masthead.
  startedYear: 2026,
  locale: 'en-GB',
} as const;

/**
 * Sections are the top-level "desks" of the magazine.
 * Each one gets its own colour, index page and RSS feed.
 *
 * To add a section:
 *   1. Add an entry below. The key (e.g. `vct`) becomes the URL: /vct/
 *   2. Create the folder src/content/posts/<key>/ and put posts in it.
 * That's all. The nav, front page, footer, archive, RSS and `npm run new` pick it up.
 *
 * color: { light, dark }  Any CSS hex colour. `light` is used on the cream paper, `dark` on the
 *        night theme. Text sits both on the paper in this colour and on top of it, so it must be
 *        dark enough in light mode and bright enough in dark mode. The build checks this for you
 *        and tells you if a colour is unreadable (dev server: a warning; `npm run build`: an error).
 * look:  The section's personality. One of:
 *        'loud'  solid colour headers, big type (Rankings)
 *        'grid'  graph paper, monospace touches, table of contents on long posts (Tech)
 *        'quiet' centred, italic, a drop cap, text first (Thoughts)
 *        'hud'   angled cuts, condensed caps, a game-UI feel (VCT)
 *        'plain' none of the above: just the colour
 */
export const SECTIONS = {
  rankings: {
    title: 'Rankings',
    blurb: 'Sitcoms, cartoons, films, anything. Sorted, argued, final (until I change my mind).',
    kicker: 'The Charts',
    color: { light: '#c02e17', dark: '#ff6a4a' },
    look: 'loud',
  },
  tech: {
    title: 'Tech',
    blurb: 'Write-ups of things I build: what worked, what broke, and what I would do differently.',
    kicker: 'Workshop',
    color: { light: '#2a3fe0', dark: '#8c9bff' },
    look: 'grid',
  },
  thoughts: {
    title: 'Thoughts',
    blurb: 'Essays, notes and opinions that do not fit anywhere else.',
    kicker: 'Notebook',
    color: { light: '#3f6b3a', dark: '#9cc48a' },
    look: 'quiet',
  },
  vct: {
    title: 'VCT',
    blurb: 'Valorant esports: matches, teams, agents, and takes I will regret by next split.',
    kicker: 'Esports',
    color: { light: '#0b6e6e', dark: '#4fd1c5' },
    look: 'hud',
  },
} as const satisfies Record<string, SectionConfig>;

export type SectionLook = 'loud' | 'grid' | 'quiet' | 'hud' | 'plain';
export interface SectionConfig {
  title: string;
  blurb: string;
  kicker: string;
  color: { light: string; dark: string };
  look: SectionLook;
}

export type SectionSlug = keyof typeof SECTIONS;
export const SECTION_SLUGS = Object.keys(SECTIONS) as SectionSlug[];
