# No Loose Ends

A personal magazine: rankings, technical write-ups and whatever else. Built with [Astro](https://astro.build); every post is a Markdown file in this repo.

## Quick start

```bash
npm install
npm run dev        # http://localhost:4321 (drafts visible, search disabled)
npm run build      # static site in dist/, plus the search index
npm run preview    # serve dist/ locally, search works here
```

## Writing

```bash
npm run new -- rankings "Best album openers"          # countdown template
npm run new -- rankings "Every Pixar film" --ranking tiers
npm run new -- tech "Building a thing"
npm run new -- thoughts "On something"
```

New posts start as `draft: true`: visible in `npm run dev`, never in the built site. Flip it to `false` to publish.

Posts live in `src/content/posts/<section>/<slug>.md(x)`. **The folder is the section** and **the filename is the URL**: `posts/tech/my-project.mdx` → `/tech/my-project/`.

The full field reference and ranking formats are in the sample post `src/content/posts/tech/writing-a-post.mdx`, which also renders on the site at `/tech/writing-a-post/`. In short:

```yaml
---
title: The headline
description: The standfirst under it (also used for RSS and link previews)
date: 2026-12-05
updated: 2026-12-20        # optional
tags: [movies, animation]  # optional
featured: true             # optional: lead story on the front page
pullquote: A line to set big on the cover   # optional
draft: false
ranking:                   # optional: makes it a countdown or tier list
  format: countdown        # or: tiers
  items:                   # best first
    - title: Ratatouille
      meta: 2007
      verdict: One line.
      score: 9.5
---
```

### Images

Put images in an `images/` folder beside the post and use `./` paths. Astro resizes them and converts them to WebP at build time, so drop in originals.

```md
![Describe what's in the picture.](./images/setup.jpg)
*Optional caption: an italic line straight after the image.*
```

Sizes go in quotes after the path: `"small"`, `"medium"`, `"wide"`, and `"left"` or `"right"` to let the text wrap round the picture (`"small right"`, `"medium left"`). Pictures on lines straight after each other, with no empty line between, sit side by side in a row at one shared height. An italic line after the last one captions the row. The rules live in `src/lib/figures.mjs`; the post "How to write a post" has examples.

For a cover, add `cover: ./images/cover.jpg` and `coverAlt: …` to the frontmatter (the build refuses a cover without alt text). It shows under the headline, on cards, and as the link-preview image. A post without a cover gets a share picture drawn for it at build time: its title on a card in its section's colour (`src/lib/share-card.mjs`).

Ranking entries can have a picture each (a poster, an album cover). Add `image:` to a countdown item, or to a tier-list item written as an object:

```yaml
    - title: The Office
      verdict: One line.
      note: |-
        A write-up as long as you like. A blank line starts a new paragraph.

        **bold**, *italic* and [links](https://example.com) work.
      image: ./images/the-office.jpg
```

The verdict is set big and in italics, so keep it short; the `note` is the entry's write-up.

In a countdown, portrait pictures fit best; anything else is cropped to a 2:3 poster shape. In a tier list, each tile takes its picture's shape (between 2:3 and 16:9), so wide screenshots work too.

For a bigger, film-like countdown, add `style: cinematic` under `format: countdown`. Each entry becomes a large, wide picture with the rank and title laid over it, and the verdict and write-up underneath. Use wide (16:9) pictures, at least 1600 pixels across; they're cropped to fit. An entry without a picture gets a plain title card. Leave `style` out (or write `style: classic`) for the poster look.

### Spoilers

Wrap text in double bars to hide it until the reader clicks: `||the butler did it||`. It works in the text and in countdown write-ups (not in headings or tables), and the hidden text stays out of the site search. The plugin is `src/lib/spoilers.mjs`, wired up in `astro.config.mjs`.

The sample posts are there to show off the layouts. Rewrite them, or delete them, before you publish.

## Customising

| What | Where |
| --- | --- |
| Name, tagline, author, links | `src/site.config.ts` |
| Sections, their colours and looks | `SECTIONS` in `src/site.config.ts` (see below) |
| Colours, fonts, spacing | `src/styles/global.css` (`:root` and the dark-mode block) |
| Domain (RSS, sitemap, canonical URLs) | `SITE_URL` in `astro.config.mjs` |
| About page | `src/pages/about.astro` |

### Adding a section

1. Add an entry to `SECTIONS` in `src/site.config.ts`:

   ```ts
   books: {
     title: 'Books',
     blurb: 'What I read, and whether you should.',
     kicker: 'Shelf',
     color: { light: '#8a4b0f', dark: '#f0a45a' },
     look: 'quiet',   // loud | grid | quiet | hud | plain
   },
   ```

2. Create `src/content/posts/books/`. The key becomes the URL (`/books/`); the nav, front page, footer, archive, RSS feeds and `npm run new` pick it up.

**Colours:** `light` is used on the cream paper, so it must be fairly dark; `dark` is used in the night theme, so it must be fairly bright. Both need 4.5:1 contrast. `npm run dev` warns and `npm run build` fails with a note saying "darker" or "brighter" if one isn't readable. A quick way to pick: choose the bright version first, then darken it until the build is happy.

**Looks:** `loud` solid colour headers and big serif; `grid` graph paper, monospace and an "On this page" sidebar; `quiet` centred italics; `hud` angled game-UI panels with hazard stripes; `plain` just the colour.

## Deploying

It's a static site, so any static host works for free. It's set up for **Cloudflare Workers**: `wrangler.jsonc`
tells Cloudflare to serve the built `dist/` folder, with the blog's own 404 page for addresses that don't exist, and
`.node-version` asks for Node 22. In the Cloudflare dashboard, import this repo from GitHub with:

- **Build command:** `npm run build` (it includes the Pagefind search step)
- **Deploy command:** `npx wrangler deploy`

Every push to `main` then rebuilds and publishes the site. Once you know the site's address, put it in `SITE_URL` at
the top of `astro.config.mjs` (it's used for the RSS feeds, the sitemap and link previews).

What the build makes for search engines and link previews:

- **Share pictures** (`/og/…png`, 1200×630): one per post without a cover, one per section page, and one for the
  rest of the site. They're drawn in the blog's own fonts by `src/lib/share-card.mjs`; countdowns never show their
  entries on them.
- **`/robots.txt`**: lets search engines in and points them to the sitemap.
- **`/apple-touch-icon.png`**: the icon for an iPhone home screen, matching `public/favicon.svg`.

Elsewhere (Netlify, Vercel, GitHub Pages), use build command `npm run build` and output directory `dist`.

## Structure

```
src/
├── content/posts/{rankings,tech,thoughts,vct}/   your writing
├── components/      Countdown, TierList, Cover, PostCard, Header…
├── layouts/         BaseLayout (head, header, footer)
├── lib/             post helpers (sections, reading time, tags, related posts)
├── pages/           routes, RSS feeds, search, archive, tags
├── styles/          global.css: the design system
└── site.config.ts   identity + sections
scripts/new-post.mjs
```
