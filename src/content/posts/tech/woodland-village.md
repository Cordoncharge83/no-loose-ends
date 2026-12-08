---
title: "Building The Woodland Village: The Engineering Behind a Playable Portfolio"
description: How turning a portfolio into a small browser game led to problems involving physics, camera movement, content architecture, and making exploration fun.
date: 2026-11-02
tags: [web, react, threejs, game-dev]
cover: ./images/woodland-village/figure-1.png
coverAlt: The traveler, seen from behind, at the woodland entrance of the village at sunset.
---

A portfolio usually asks people to scroll.

Read an introduction, look through some projects, open a case study, and download a CV or contact info.

That format works. But at this day and age, that's no longer sufficient and I wanted to try something more personal: a small world where visitors could discover my work by exploring it.

That idea became **The Woodland Village**, a browser-based 3D portfolio set in a small village at sunset. You guide a traveler through its streets, inspect objects inside buildings, and collect project stories in a journal.

Smosh Story Finder lives in a tavern. Bargainy has a trading post. DuelSync occupies a tournament yard. Professional experience belongs in a workshop, while education and skills have their own schoolhouse.

The concept is playful, but building it has raised some practical questions :

- How do you make movement feel consistent across different screens?
- How do you stop the camera from passing through walls without making it jump around?
- How do you keep the visible village, its collision geometry, and its interaction points aligned?...

This article will cover the systems already implemented, the decisions behind them, and the work still ahead.

## 1. Giving the portfolio two ways to be explored

The first design constraint was straightforward: exploring should be optional.

Someone interested in the game can walk around, discover buildings, and gradually fill their journal. Someone looking for a particular project, or who simply wants to get straight to the point should be able to do so.

That led to two complementary experiences.

The village offers a spatial introduction to my work, while a conventional portfolio provides scannable pages for projects, experience, education, and skills.

That small distinction lets the experience serve different visitors without making either path feel incomplete.

## 2. Choosing an architecture around those experiences

The two sides use different tools because they have different responsibilities.

| Responsibility | Technology |
| --- | --- |
| Village interface and application state | React and TypeScript |
| 3D scene and rendering | Three.js and React Three Fiber |
| Character movement and collision | Rapier |
| Village development and production build | Vite |
| Conventional portfolio | Next.js App Router and Tailwind CSS |
| Conventional portfolio content | Markdown with build-time Zod validation |
| Character preparation | Blender and Python tooling |
| Discovery persistence | Browser localStorage |

The village runs in the browser without an application backend or database.

Its content is bundled with the application, physics runs locally, and discoveries belong to the visitor’s browser.

The conventional portfolio uses Next.js with static export enabled. Its pages are generated during the build, and its hosting configuration points Cloudflare Workers static assets at the exported directory. That setup does not require a running Next.js server. The configuration is visible in the [companion repository](https://github.com/Cordoncharge83/portfolio2/blob/main/next.config.ts).

Both experiences can therefore be distributed as static files, even though one behaves like a small game.

The complexity sits mostly in the client, the content preparation, and the build process.

## 3. Turning a village map into application data

It all started with a hand-drawn map: an entrance leading toward an old tree, branching streets, project destinations, and a northern gate.

Drawing the layout is one thing. Bringing it to life in code is another.

For instance, a building has several representations:

- The geometry visitors see.
- The collision shapes that stop them from walking through it.
- The coordinates used by navigation checks.

If those representations are maintained independently, moving a building becomes incredibly risky : The model might move while its invisible walls stay behind. A ledger might appear on a desk while its interaction prompt remains outside...

To reduce that drift, the village uses a shared layout definition.

Buildings have identifiers, positions, and rotations. Furniture layouts describe dimensions and positions relative to their building. Shared transformation helpers convert those local coordinates into world coordinates.

These same definitions feed rendering and collision construction.

Interaction checks use the building’s coordinate system as well. For example, a workshop display is defined relative to the workshop, then the visitor’s position is transformed back into that local space when checking proximity.

This helps avoid offering interactions through walls and other unwanted/buggy interactions.

The village’s buildings double as an information structure:

| Destination | Portfolio content |
| --- | --- |
| Story & Supper | Smosh Story Finder |
| Trading post | Bargainy |
| Map lodge | Comp Atlas |
| Tournament yard | DuelSync |
| Workshop | Professional experience and leadership |
| Schoolhouse | Education and skills |

Each location gives its content a recognizable home, while the shared layout keeps that home consistent across systems.

## 4. Separating React state from continuous movement

React handles the application’s discrete states well.

The visitor can be playing, reading the journal, viewing the map, changing settings, or sitting in the pause menu.

Routing every movement update through React state would introduce unnecessary component work into the rendering loop. Instead, the game keeps continuous values in refs and updates Three.js objects inside React Three Fiber’s `useFrame`.

That division follows React Three Fiber’s [guidance for fast updates](https://r3f.docs.pmnd.rs/advanced/pitfalls): use direct mutations for continuous animation, and account for elapsed time.

In this project, React state handles menus, discovery records, and settings. The frame loop handles movement, character orientation, animation playback, and camera updates.

The loop reports a nearby destination back to React when the destination changes. It does not repeatedly publish the same interaction state every frame.

The result is a useful boundary: the game loop maintains motion, while React manages what the visitor can read and do.

## 5. Making movement independent of rendering speed

This is a very common issue in game dev, and it is no different in this scenario : A browser does not render at a perfectly consistent rate.

One display may refresh at 60 Hz, another at 144 Hz. A busy frame can take longer than the frames around it.

If movement advances by a fixed distance on every rendered frame, the traveler’s speed depends on the visitor’s machine.

The village instead advances physics at a fixed **60 Hz timestep**.

An accumulator tracks elapsed time. Whenever enough time has accumulated, the simulation advances one step. Rendering then interpolates between the previous and current physics positions.

In simplified form:

```ts
accumulator += delta;

while (accumulator >= PHYSICS_STEP) {
  previous.copy(current);
  current.copy(stepPhysics());
  accumulator -= PHYSICS_STEP;
}

rendered.lerpVectors(
  previous,
  current,
  accumulator / PHYSICS_STEP,
);
```

This keeps physics updates regular while allowing the visible traveler to move smoothly between them. It introduces roughly one physics step of interpolation delay, a trade-off for smoother presentation.

Movement input is normalized before applying speed, so moving diagonally does not make the traveler faster.

The current tuning uses 2.9 metres per second for walking and 5 metres per second for running.

Rapier handles collision through a kinematic character controller and capsule collider. Buildings and furnishings use simplified static collision shapes. The controller includes ground snapping and a small autostep allowance for thresholds.

The scope stays deliberately modest: grounded walking and running, with no jumping or climbing.

## 6. Fixing a camera problem that only became obvious while sprinting

One of the more interesting bugs involved the player camera.

An earlier implementation compared the camera’s distance from the moving player with the available camera distance. If the difference became too large, it corrected the camera position.

That sounded reasonable until sprinting exposed a problem:

At higher movement speed, ordinary camera lag could exceed the correction threshold. The system interpreted that lag as a reason to snap the camera forward, even on an unobstructed path.

The fix was to separate three concerns:

1. Following the traveler’s position.
2. Smoothing changes in viewing direction.
3. Moving the camera inward when a real obstacle blocks it.

The camera now follows the same interpolated position used to render the traveler. Its translation no longer has to repeatedly catch up with a separately moving target.

Viewing direction is smoothed using a time-based interpolation factor:

```ts
const smoothing = 1 - Math.exp(-14 * delta);
```

Collision clearance is handled separately. A ray is cast from the camera pivot toward the intended camera position, excluding the traveler’s collider.

When an obstacle appears, the camera retracts immediately, and when it clears, the camera gradually returns to its normal distance.

Those behaviours serve different purposes. Immediate retraction helps avoid passing through geometry and gradual recovery makes the return smoother.

I added regression checks at simulated rendering rates of 30, 60, 90, and 144 frames per second, along with uneven frame timings.

The underlying lesson was useful: a camera correction should respond to the condition it is intended to solve. Movement lag was not reliable evidence of an obstruction.

## 7. Building the journal as a readable interface

The journal carries most of the actual portfolio content.

It needs to feel like part of the village while remaining comfortable to read. That is why it uses ordinary HTML and CSS above the 3D scene.

The book styling comes from parchment pages, a leather frame, bookmarks, typography, and image placement. Each entry contains structured pages for its story, engineering details, or gallery.

The modal uses a native dialog, with focus handling and keyboard navigation. Movement input is cleared when play becomes inactive, preventing a held movement key from continuing to move the traveler behind an open journal.

Mouse capture also follows the application mode. Reading releases the pointer; returning to play attempts to capture it again. A right-drag fallback supports looking around when pointer capture is unavailable.

![The Smosh Story Finder entry in the traveler’s journal](./images/woodland-village/figure-2.png)

The journal’s reading layout adapts to narrower windows, and the interface includes reduced-motion styling.

## 8. Saving discoveries without creating an account system

Discovery persistence is intentionally small.

The browser stores a versioned record containing entry identifiers:

```json
{
  "version": 1,
  "entries": ["smosh", "workshop"]
}
```

Loading that record involves more than parsing JSON.

The decoder checks the version, verifies that entries form an array, filters out unknown identifiers, and removes duplicates. Invalid data falls back to an empty discovery list.

Discovering the same project again also leaves progress unchanged.

The garden gate opens when all six required entries have been discovered. It checks membership in that required set, rather than simply accepting any six saved values.

That distinction became relevant as the content evolved. An older save containing the future-project chapter must remain readable, but that bonus entry cannot substitute for the schoolhouse discovery.

Storage can also fail. Browser restrictions or write errors should not prevent someone from reading a project.

There is no account system or cloud synchronization. Position and settings are not currently persisted either. The saved data covers the part of the experience that benefits most from surviving a refresh: what the visitor has already explored.

## 9. Treating assets as a repeatable preparation process

The environment uses selected Quaternius assets, while the traveler is customized from KayKit assets.

Using existing assets still leaves engineering work to do.

A glTF model may reference separate buffers and textures. Copying the model alone can produce a file that loads incompletely or appears without its materials.

The preparation script therefore copies the selected models together with their referenced resources, preserves their relative paths, and retains license files.

Runtime PNG textures are limited to 1024 pixels. Original source files remain separate, and receipts record hashes for both source and processed files.

This makes the preparation process easier to inspect and repeat.

The traveler has its own preparation pipeline. The exported GLB contains a skinned character and seven animation clips. The current game loop uses Idle, Walk, and Run, with short fades between states; the additional clips are available in the asset but are not all connected to gameplay.

Keeping that distinction clear matters. Exporting an animation and integrating it into an interaction are separate pieces of work.

There are also modest rendering controls. Normal mode caps device pixel ratio at 1.5, while low-graphics mode uses a ratio of 1 and disables shadows.

These controls provide a way to reduce rendering cost.

## 10. Connecting the conventional portfolio without duplicating everything forever

The conventional portfolio introduces a different maintenance problem: how should project content be authored?

Its implementation stores projects and experience entries in Markdown files, with structured frontmatter for fields such as status, technologies, links, and images.

During the build, Zod validates those fields. A malformed entry produces an error identifying the file and validation problem. The loader also checks that each slug matches its filename.

That means content errors can be caught before publication. The implementation is in the repository’s [content loader](https://github.com/Cordoncharge83/portfolio2/blob/main/lib/content.ts).

The writing formats have different needs. A long case study can work well on a normal webpage, while the journal benefits from shorter sections and a different reading rhythm.

The useful direction is to share facts, links, statuses, and media while allowing each experience to present them appropriately.

## 11. Checking the connections between systems

Several important checks exercise the boundaries between components.

The physics tests include routes through the village, entrances, furnishings, rotated walls, closed cottages, world boundaries, and the locked and unlocked gate.

Camera tests cover sprinting, uneven frame timings, obstacle recovery, and resets.

Journal tests cover duplicate discoveries, malformed records, unavailable storage, older saves, and the gate’s six-entry requirement.

Visual checks remain necessary too. A passing collision test cannot tell me whether a doorway looks inviting or whether a journal page feels cramped.

Deployment preparation has its own boundary: the village is intended to live under `/village/`.

A URL such as `/assets/model.glb` would point to the hostname root, so runtime asset paths pass through a helper that applies Vite’s configured base path. Journal images use the same approach.

The production resource checker follows model dependencies and verifies that expected resources resolve correctly. The recorded check covered 71 unique resources, including models, fonts, screenshots, scripts, and styles.

A successful local build, a working production preview, and a public deployment are separate milestones.

---

### Final thoughts :

What has made this project interesting is how often a visual idea turns into a question about system boundaries.

The map becomes shared layout data. Smooth movement becomes a timing problem. A camera bug becomes a lesson in separating follow behaviour from obstruction detection. A journal becomes both a reading interface and a small persistence system.

The Sleeping Village is giving me room to work on all of those problems within one coherent experience.

And if someone would rather go straight to the projects, the portfolio should make that easy too.

Thank you for reading


*This post was first published on [Hashnode](https://smosh-stories-finder-tech.hashnode.dev/building-the-woodland-village-the-engineering-behind-a-playable-portfolio).*
