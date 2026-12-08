---
title: "Building Smosh Story Finder: The Engineering Behind a Searchable YouTube Archive"
description: How a small fan project turned into an exercise in data engineering, automation, and building reliable software.
date: 2026-10-25
tags: [web, react, python, automation, cloudflare]
cover: ./images/smosh-story-finder/cover.jpg
coverAlt: "The Smosh Story Finder banner: \"Find the story. Relive the reactions.\" with 1000+ stories and 170+ episodes, next to an illustrated couch."
---

I watch a lot of Smosh's *Reading Reddit Stories*. If you're unfamiliar with it, the concept is pretty simple: some Smosh members (and sometimes external guests) sit on a couch, read stories from Reddit, and discuss them. Sometimes the discussions are hilarious, sometimes they're surprisingly insightful, and sometimes you just can't believe what you're hearing.

But there's a problem.

The series has been running for years, with hundreds of episodes and even more individual stories. What if I wanted to revisit a particular story? Or find every episode featuring a specific combination of guests?

YouTube lets me search for videos, but not individual stories buried inside them.

So I decided to build [Smosh Story Finder](https://smosh-story-finder.moudka.com/), a fan-made website that lets users search individual stories by title, subreddit, and guests, then jump directly to the relevant moment in the YouTube video.

At first glance, it sounds like a fairly straightforward frontend project.

And to some extent, it is.

But as the project grew, I found myself dealing with some interesting problems: extracting structured information from inconsistent sources, preserving data integrity across imports, automating updates without compromising accuracy, and deciding how much infrastructure a project like this actually needs.

Here's how I approached those problems, what I built, and what I learned along the way.

---

## 1. Starting with the product, not the technology

Before choosing a stack or thinking about architecture, I established what the website actually needed to accomplish.

The core experience was simple:

- Select one or more guests to find episodes featuring that combination.
- Search for individual stories by title or filter by subreddit.
- Browse the results without excessive loading or navigation.
- Jump directly to the corresponding timestamp on YouTube.

I also wanted it to feel like a Smosh project, rather than a generic search engine.

That's where the couch-inspired interface, rotating guest portraits, and flip cards came from.

![The Smosh Story Finder home page: guest portraits arranged like the show's couch in a rotating carousel, above a title search and a subreddit filter.](./images/smosh-story-finder/figure-1.png)

The interface is probably the first thing people notice, but the most important design decision came much earlier.

I needed to decide what a *story* actually was from a data perspective.

A YouTube video isn't a story. It's an episode that can contain several stories, each with its own title, subreddit, timestamps, and potentially a Reddit source link.

That distinction became the foundation of the application.

## 2. Keeping the architecture deliberately simple

The application uses:

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Styling and interaction | CSS, Motion, Radix UI |
| Data processing | Python |
| Source collection | YouTube Data API v3 |
| Automation | GitHub Actions |
| Storage | Version-controlled JSON catalogue |
| Hosting | Cloudflare Pages |
| Dynamic social metadata | Cloudflare Pages Functions |

One of the decisions I'm happiest with is something I **didn't** implement.

I didn't build a traditional backend or set up a database.

At least, not for the current version.

### Why no database?

My initial instinct was to create a proper database, expose an API, and let the frontend query it.

But I eventually asked myself: *What would that actually solve right now?*

The data is relatively small, mostly read-only, and updated in batches rather than continuously.

There are no user accounts, no real-time collaboration, and no requirement for users to modify the underlying catalogue.

A relational database and API would work, but they'd also introduce additional infrastructure and maintenance.

Instead, I went with a static JSON catalogue containing the episode records, stories, and guest profiles.

The frontend imports that data and performs the filtering directly in the browser.

This provides several advantages:

- No database or query server to maintain.
- No search endpoint for every filter interaction.
- Catalogue changes can be reviewed through Git.
- Deployments remain relatively straightforward.
- The application can be hosted using mostly static infrastructure.

Of course, this approach has limitations.

The catalogue is bundled into the frontend, updates require a new build and deployment, and client-side filtering may become less appropriate as the dataset grows significantly. For now, though, it fits the workload.

**One thing I keep coming back to: engineering isn't always about choosing the most sophisticated solution. It's about knowing when what to choose, based on your needs, and not what's new.**

## 3. The real challenge: where does the data come from?

This was easily the most interesting part of the project.

At the time of making this tool, there were around 180 YouTube videos, each containing multiple stories, and needing to extract:

- The episode title and publication date.
- The individual story titles.
- The start timestamp of each story.
- The Reddit posts associated with those stories.
- The guests featured in the episode.
- Consistent subreddit labels.

Doing all of this manually might work for a small prototype, but it doesn't scale well as an ongoing workflow.

So I started building a data collection pipeline.

### *Step one: YouTube as the starting point*

I used the YouTube Data API v3 to retrieve metadata from the official Smosh Reddit Stories playlist.

A Python collector enumerates the playlist, fetches video information in batches, and identifies episodes that haven't yet been added to the catalogue.

YouTube descriptions are especially useful because they often include chapter timestamps and links to the original Reddit posts.

But there's a catch : These descriptions aren't a clean, standardized dataset.

Some chapters have Reddit links. Others don't. Timestamps can use different formats. Descriptions contain additional sections such as introductions, sponsor segments, or credits. So not every chapter necessarily represents a new story.

=> Simply splitting descriptions into timestamped sections would produce unreliable results.

### *Step two: Parsing without pretending the data is perfect*

I implemented parsing rules that distinguish potential story chapters from known non-story sections.

The collector extracts timestamps, associates Reddit links with their corresponding chapters, and uses available source information to propose story titles and subreddit labels.

When Reddit metadata is available, the original title can be used. Otherwise, the chapter title serves as a fallback.

Importantly, that fallback isn't treated as a verified original Reddit title.

There are also some interesting edge cases :

- A Reddit story might come from a comment rather than the original post. In that situation, using the parent thread's title could be misleading.
- Multiple Reddit links within a chapter might represent an original story and an update, rather than two entirely separate stories.
- Guest credits also require normalization because the same person can be referenced using different name formats.
- Some reddit links might point to deleted posts, and some stories might not include Reddit links at all...

Rather than trying to guess my way through every ambiguous situation, I decided that uncertain data should be flagged for review.

That decision shaped the next part of the architecture.

## 4. Automation reduces manual work, but doesn't fix the data

I initially wanted the import process to be as autonomous as possible.

The ideal scenario sounded great: discover new episodes, extract the stories, update the catalogue, and deploy everything automatically.

But after considering how inconsistent the source data can be, I realized that **automating publication wasn't the same thing as automating collection**.

A system could successfully extract six timestamped sections from an episode that only contains five actual stories.

If those results were published automatically, the website would gradually accumulate incorrect data.

So I separated the pipeline into distinct stages.

![The publishing pipeline: YouTube playlist, Python collector on GitHub Actions, browser-based review tool, import validation, an explicit publish step, the versioned JSON catalogue, and the React site on Cloudflare Pages.](./images/smosh-story-finder/figure-2.png)

### Collection
A scheduled GitHub Actions workflow checks for missing episodes every week.

It runs the Python collector and produces a report containing candidate episodes, extracted stories, source references, and potential issues.

Crucially, this step never changes the public catalogue.

### Review
The resulting report can be opened in a separate, custom made, browser-based review tool.

Instead of editing spreadsheets or modifying JSON files manually, I can inspect and correct the data through a dedicated interface.

For example, I can:

- Correct a story title or timestamp.
- Resolve missing or inconsistent subreddit information.
- Mark an incorrectly identified section as skipped.
- Update guest associations.
- Create or modify guest profiles and portraits.

Once the batch is reviewed, the tool exports a ZIP containing the corrected records, guest information, portraits, and review decisions.

![The browser-based import review tool, showing a batch of 15 episodes and 95 stories with filters by review status.](./images/smosh-story-finder/figure-3.png)

### Validation and publication

The reviewed ZIP is uploaded to the repository and processed using another GitHub Actions workflow.

This workflow supports two modes: **preview** and **publish**.

Preview generates the proposed changes and reports issues without modifying the live catalogue.

Publish validates the batch, runs the importer and website checks, builds the application, and commits the approved changes. Cloudflare Pages then deploys the updated website.

I deliberately kept these operations separate.

The weekly workflow can discover new content without requiring my attention every time it runs. But nothing goes live until I've explicitly approved it.

This is a hybrid approach: automation handles repetitive work, while human review handles uncertainty.

And for this kind of dataset, I think that's a reasonable trade-off.

## 5. Preventing imports from corrupting existing data

Once I had a functioning import workflow, I ran into a different category of problems.

What happens if I process the same episode twice? What if an episode already exists, but its story titles have been manually corrected? What if an import references a guest profile that doesn't exist? What if only part of an episode passes validation?

These situations are easy to overlook when working with an initial dataset. They become much more important when the application is already live.

I introduced several rules to make imports safer.

### *Stable identifiers and duplicate detection*

Episodes are identified using their YouTube video IDs.

The importer checks existing records before adding anything new, preserving the original episode and story identifiers.

Existing manually corrected information isn't just replaced by a later collection attempt.

An already-imported batch should produce no duplicate records when processed again.

In other words, repeated imports are designed to be **idempotent**.

### *Episode-level consistency*

Another important decision was treating an episode as a complete unit during import.

If an episode contains several stories and one required entry is still unresolved, the importer holds the episode rather than publishing an incomplete version.

Stories intentionally marked as skipped are treated differently from stories that still require review.

### *Preserving previous work*

The importer also validates guest references, checks for conflicting identifiers, and preserves existing catalogue entries.

Guest portraits go through image validation and optimization before being incorporated into the website assets.

Previously skipped episodes are recorded in an import ledger so they don't keep appearing as new candidates.

These protections might seem excessive for a fan project, but they solve a very practical problem:

**I wanted to be able to update the website confidently without being afraid of breaking information I'd already verified.**

And once the system was reliable enough, maintaining the catalogue became much more manageable.

![A GitHub Actions summary of a reviewed import in publish mode, listing each episode added with its date and number of stories.](./images/smosh-story-finder/figure-4.png)

## 6. Making hundreds of stories searchable

Once the data was structured, the frontend became much more straightforward.

Each story references an episode, and each episode contains information about its guests.

That makes it possible to combine different filtering dimensions without duplicating episode metadata across every story.

### Combining filters

Guest selection uses AND semantics.

Selecting Angela and Chanse, for example, returns stories from episodes featuring both of them, rather than every episode featuring either one.

The results can then be narrowed further by story title or subreddit.

I also needed to account for differences in punctuation and formatting.

A user shouldn't have to reproduce the exact punctuation of a story title for the search to work.

The search logic therefore normalizes text before comparison, including case, Unicode accents, apostrophe variants, and punctuation.

Here's a simplified extract from the normalization function:

```typescript
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/['‘’ʼ`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
```

This is only part of the normalization logic, but it illustrates the idea: normalize the searchable text once, then apply consistent matching rules.

### Rendering results incrementally

Even with fast filtering, rendering every matching story card immediately isn't ideal.

The result feed initially renders a small batch of stories, then loads more as the user approaches the end of the visible content using `IntersectionObserver`.

This reduces the initial amount of DOM work without requiring a pagination API.

The stories are grouped by episode, and each card links directly to its timestamp in the original video.

![The site on a phone: six stories found featuring Amanda and Tommy, with a story card from r/AITA above the episode it belongs to.](./images/smosh-story-finder/figure-5.jpg)

### Making searches shareable

Another feature I wanted was the ability to share a specific selection.

Filters are serialized into URL query parameters, so a combination such as:

```text
?guest=angela&guest=chanse
```

can be copied, shared, and restored when someone opens the page.

One issue with client-rendered applications is that social platforms don't necessarily execute JavaScript when generating link previews.

To address that, I added a small Cloudflare Pages Function that reads the filter parameters and updates the page's title and Open Graph metadata using `HTMLRewriter`.

That way, a shared filtered link can describe the selected stories rather than always displaying the generic homepage preview.

It was a small addition, but a useful example of introducing server-side behavior only where it provided a clear benefit.

## 7. A visually simple interaction can be surprisingly complicated

The guest carousel was another interesting challenge.

Visually, it's a rotating arrangement of guest portraits inspired by the show's couch.

Underneath, it's built using React and Motion, with transforms that position and scale the cards to create the illusion of depth.

But getting the animation to look right wasn't the hardest part.

Getting it to **behave correctly across different inputs** was.

On desktop, users can navigate with the arrows or drag the carousel using a mouse.

On mobile, horizontal swipes should rotate the portraits, while vertical gestures should still allow the page to scroll normally.

A tap should select a guest, but a drag shouldn't accidentally trigger a selection.

There are also keyboard navigation and focus considerations.

That meant handling pointer gestures, distinguishing taps from drags, cancelling unintended clicks, and ensuring the carousel remained usable without relying exclusively on pointer input.

The implementation also accounts for reduced-motion preferences.

This reinforced something I've learned from working on interfaces in general:

**A feature can look simple in a design mockup while hiding a surprising amount of interaction complexity.**

It was a good reminder that visual polish and functional correctness are two different challenges.

## 8. What I'd do differently, and what's next

I'm happy with the direction the project has taken, but I certainly wouldn't call the architecture perfect.

There are still trade-offs and limitations.

**The archive isn't complete yet.** The collector currently works from the official playlist, so broader coverage verification is still worth improving.

**Data quality still requires attention.** Some source information is genuinely ambiguous, and no amount of parsing logic can guarantee that every extracted story is correct.

**The current architecture assumes a manageable catalogue size.** If the archive becomes substantially larger or gains user-generated content, I may need to reconsider how data is stored, indexed, and served.

**Automation doesn't eliminate maintenance.** It changes where maintenance happens. Instead of manually entering every story, I spend more time reviewing edge cases and improving validation rules.

And that's fine.

One thing I want to avoid is introducing complexity just because the project is growing.

If a static catalogue continues to meet the application's needs, there's little reason to replace it prematurely.

For now, my focus is on improving coverage, refining the review workflow, and making the experience better for the people actually using the website.

## 9. What this project taught me

Smosh Story Finder started as a relatively small idea: make it easier to find specific Reddit stories from videos I enjoy.

But building it exposed me to several interesting engineering problems.

I had to think about how to model information, how to deal with imperfect external data, how to make imports repeatable, how to keep automation under control, and how to make a visually interactive website work reliably across devices.

Perhaps the biggest lesson was that **the complexity of a project isn't necessarily proportional to the complexity of its interface**.

A search bar and a grid of cards don't look particularly complicated.

But what makes those results useful is the system behind them: the decisions about where the data comes from, how it's verified, how it's maintained, and what happens when something goes wrong.

I also learned that small personal projects are excellent opportunities to practice engineering judgment.

There's no requirement to use a particular architecture, no need to introduce technology to satisfy someone else's checklist, and plenty of room to experiment.

You can start with the simplest solution that works, discover its weaknesses, and improve it as the actual problems become clearer.

And sometimes, a fan project about people reading ridiculous Reddit stories turns into a surprisingly useful engineering exercise.

---

### Try it yourself

The website is live at [**smosh-story-finder.moudka.com**](https://smosh-story-finder.moudka.com/).

It's still a work in progress, and I'm continuing to expand the archive and improve the experience.

If you try it, I'd genuinely appreciate feedback, whether it's about the interface, missing stories, incorrect information, or ideas for new features.

And if you're a developer who's worked on a similar data collection or review pipeline, I'd also be interested in hearing how you approached it.

*Thanks for reading!*


*This post was first published on [Hashnode](https://smosh-stories-finder-tech.hashnode.dev/building-smosh-story-finder-the-engineering-behind-a-searchable-youtube-archive).*
