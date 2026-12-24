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
ranking:                   # optional: a countdown or a tier list after the text (tier lists in the text: see below)
  format: countdown        # or: tiers
  items:                   # best first
    - title: Ratatouille
      meta: 2007
      verdict: One line.
      score: 9.5
---
```

### Images

Put images in an `images/` folder beside the post and use `./` paths. Astro converts them to WebP in several sizes at build time (a phone gets a smaller file than a big screen), so drop in originals.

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

### Tier lists in the text

A post can have as many tier lists as you like, anywhere in its text. The studio's *Tier list* button does all of this for you. By hand, the lists go under `tierlists:` at the top of the post:

```yaml
tierlists:
  - title: The knives                            # optional
    tiers:
      - tier: S
        label: Would buy twice                   # optional
        items:
          - Reaver                               # just a name
          - { title: Ion, note: So clean, image: ./images/ion.jpg }
          - { image: ./images/prime.jpg }        # just a picture
      - tier: A
        items: [Oni, Sovereign]
    honourable: [Magepunk]                       # optional: didn't make the board
  - tiers:                                       # the second list
      - { tier: S, items: [Vandal, Phantom] }
```

In the text, a line of its own says where each of them goes, with an empty line above and below it. `1` is the first list, `2` the second:

```md
Let's start with the knives.

[[tier list 1]]

And now for the rifles.

[[tier list 2]]
```

A list the text doesn't mention comes after the text, and the build tells you. A single tier list after the text can also be written as `ranking:` with `format: tiers`, which takes the same `title`, `tiers` and `honourable`.

An item needs a `title` or an `image`. If a picture stands alone, give it an `alt`, a few words on what it shows, for readers who can't see it.

### Spoilers

Wrap text in double bars to hide it until the reader clicks: `||the butler did it||`. It works in the text and in countdown write-ups (not in headings or tables), and the hidden text stays out of the site search. The plugin is `src/lib/spoilers.mjs`, wired up in `astro.config.mjs`.

The sample posts are there to show off the layouts. Rewrite them, or delete them, before you publish.

## The magazine

The Archive page (`/archive/`) is a magazine you leaf through, with the plain list one click away. It makes itself from your published posts, so there's nothing to do when you publish: the next build adds the post to the newest issue.

There's one issue a month. A month with fewer than three posts is bound together with the next one, so an issue is always worth picking up, and only the newest issue still grows. The number three and the magazine's few words of its own (the welcome, the goodbye, adverts for your own projects) are in `src/magazine.config.ts`.

Text, pictures, tables, code, rankings and spoilers are all printed. A tier list is printed where it stands in the text; if it's the only one of its post and has pictures, every tier gets a page of its own. A video, an embed or an interactive part can't be, so the magazine shows a small card there that leads to the article.

Only the pages around the open one are in the browser at any time, and an article's text is fetched when its issue is opened, so the archive stays light however many posts there are. Without JavaScript, or if anything goes wrong, visitors get the list.

### Opening pages

Every post opens with a page of its own. The blog picks one that suits the post: big numerals for a countdown, a receipt for a tier list, and otherwise by the section's look (a tactics board for `hud`, a blueprint for `grid`, a still life for `quiet`, a big title for the rest). To choose yourself, use the studio's *Opening page* panel, or write it at the top of the post:

```yaml
opener: blueprint                      # numbers, receipt, tactics, blueprint, still, letters or poster
opener: { style: still, variant: 3 }   # with the drawing number 3 (any whole number gives another one)
opener:                                # a picture of your own (without `image` it takes the post's cover)
  style: poster
  image: ./images/lighthouse.jpg
  imageAlt: A lighthouse in the evening.
```

`numbers` needs a countdown and `receipt` a tier list. If a post asks for a page it can't have, the build says so and the post gets the automatic one.

The drawings are made by code (`src/magazine/art/`), in the section's colours. Without a `variant`, the drawing comes from the post's address and stays the same for as long as the address does. A picture drawn by hand for one post goes into the same folder and gets a line in `src/magazine/drawings.json`.

**Adding a style:** describe it in `STYLES` in `src/magazine/styles.js`, write its page in `src/magazine/openers.js` and its look in `src/magazine/openers.css`. The studio shows it by itself.

## Customising

| What | Where |
| --- | --- |
| Name, tagline, author, links | `src/site.config.ts` |
| Sections, their colours and looks | `SECTIONS` in `src/site.config.ts` (see below) |
| Colours, fonts, spacing | `src/styles/global.css` (`:root` and the dark-mode block) |
| Domain (RSS, sitemap, canonical URLs) | `SITE_URL` in `astro.config.mjs` |
| About page | `src/pages/about.astro` |
| The magazine: posts per issue, welcome, adverts | `src/magazine.config.ts` |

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
├── lib/             post helpers (sections, reading time, tags, related posts, issues, opening pages)
├── magazine/        the magazine on /archive/: reader, page layout, opening pages and their drawings
├── pages/           routes, RSS feeds, search, archive, tags
├── styles/          global.css: the design system
├── magazine.config.ts   the magazine's settings
└── site.config.ts   identity + sections
scripts/new-post.mjs
```
