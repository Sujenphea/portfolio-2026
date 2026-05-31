# Preloader redesign — hero counter, film grain, staggered-strip curtain

Design spec for reworking the loading page (`src/components/Preloader/`).
Date: 2026-05-31.

## Intent

Replace the current preloader (3D image carousel + small `%` counter, fade-out
exit) with an awwwards-grade loading experience built on the existing dark,
monospace foundation:

1. A solid dark screen with subtle animated **film grain**.
2. A **large cream counter** (`000 → 100`) as the sole focal point.
3. A **staggered vertical-strip curtain** that lifts straight up to reveal the
   site (Version A — the loading screen itself is the curtain; no extra color
   layer).

## Colors — new tokens required

The existing theme is **light** (`--color-bgColor: #f9f9f9`,
`--color-contentColor: #1d1d1d`); there is no dark background token and no cream
accent (the `--color-accent-*` tokens are reds; nearest cream is
`--color-neutral-300` `#e6ded5`). The preloader's dark screen + cream number need
dedicated tokens added to the `@theme` block in `src/styles/global.css` (per
CLAUDE.md: never hardcode colors in markup). Proposed:

- `--color-preloader-bg: #0a0a0a` — the dark loading screen / strip color.
- `--color-preloader-fg: #e8e4d8` — the cream counter (or reuse
  `--color-neutral-300` `#e6ded5` if we prefer not to add a second token).

Referenced below as bg = preloader-bg, cream = preloader-fg.

## Look (during load)

- **Background:** solid near-black, `--color-preloader-bg` (`#0a0a0a`), full
  viewport.
- **Counter:** the focal point, centered. Counts `000 → 100`, zero-padded to 3
  digits so its width never jumps as it climbs. Color cream
  `--color-preloader-fg` (`#e8e4d8`). Font `--font-mono` ("PPNeueMontrealMono"),
  `tabular-nums`. Sizing: **large but contained** — big, with comfortable
  viewport margins (not edge-to-edge). Responsive clamp so it stays contained on
  mobile and desktop.
- **Film grain:** a **subtle**, barely-there animated noise texture over the
  whole screen — tactile/editorial, not visibly heavy. Sits above the background
  but **below the counter** so it never washes out the cream number.
- **Carousel:** removed entirely (markup + carousel logic deleted from
  `PreloaderManager.ts`).
- **Timeout / retry:** the existing "Taking longer than expected." message and
  Retry button stay, with current behavior (`onTimeout` → show, Retry →
  `loader.reset()` + `loader.load()`).

## Exit (curtain)

Triggered at the existing threshold (smoothed progress ≥ ~99, same as today):

1. The cream counter fades out.
2. The dark screen is sliced into ~5-6 **vertical strips**. Each strip
   translates straight **up and off the top** of the viewport.
3. Strips are **staggered** (each starts a fraction after the previous) and each
   has a **rounded top edge** so the motion reads as a soft "bubble up" rather
   than a flat block.
4. As the strips clear, the site underneath is revealed. One continuous motion,
   no intermediate color.
5. On completion, fire the existing event so the site's content animates in
   exactly as it does today.

## Behavior & safety

- **Reduced motion** (`prefers-reduced-motion`): skip the grain animation and the
  strip choreography — fall back to a clean fade-out (current behavior spirit).
  Counter still updates; no decorative motion. Follow the project's GSAP gating
  convention.
- **Contract preserved:**
  - `PreloaderManager.animatePreloader(percent)` continues to feed the counter
    (called from `AppManager.onProgress`).
  - The smoothed-progress `update()` loop and `RAFCollection` registration stay.
  - The completion path still dispatches
    `Properties.loader.onLoadAnimationComplete` after the exit finishes, so
    `AppManager.animateInContent()` runs as before.
- Teardown removes the `update` rAF and kills any GSAP timelines/ticker added for
  the grain.

## Tech

- **Film grain:** lightweight, self-contained animated layer that does NOT depend
  on the persistent Three.js canvas (that canvas is what's loading). Options to
  decide at plan time: a small tiling noise PNG/SVG with animated
  `background-position`/opacity, or a tiny 2D canvas drawing noise frames at a
  throttled rate. Must be cheap (no per-pixel work every frame at full res) and
  honor reduced-motion.
- **Strips + stagger:** GSAP, matching the existing preloader animation style
  (`gsap.timeline`, eases consistent with the project). Rounded top via
  `border-radius` on each strip element. Strips are DOM children of the preloader
  container, sized to equal vertical columns covering the viewport.
- **Counter:** driven from the existing smoothed `percent.smoothValue`; format
  with zero-padding to 3 digits.

## Markup changes (`Preloader.astro`)

- Remove the image-carousel block (`#loader-image-wrapper`, `[data-loader-image]`)
  and its `images` array.
- Replace the small `#loader-percent` (`14px`) with the large hero counter
  element (still id-addressable for the manager).
- Add the film-grain layer element.
- Add the strip layer: a row of N strip elements covering the viewport (these are
  the dark "curtain" — the background color moves with them, so the base bg fill
  and the strips should be coordinated so there's no flash/gap when they lift).
- Keep the timeout/retry block.

## Files touched

- `src/components/Preloader/Preloader.astro` — markup rework (above).
- `src/components/Preloader/PreloaderManager.ts` — remove carousel logic; add
  3-digit counter formatting, grain control, and the staggered-strip exit
  timeline; preserve progress/timeout/contract logic.
- Possibly a small grain asset under `public/images/` if the texture approach
  needs one.

## Out of scope

- The loader/progress source (`Properties.loader`) and its events.
- Route-transition curtains elsewhere in the app.
- Any WebGL renderer changes.

## Success criteria

- Solid dark screen, subtle animated grain, large contained cream `000→100`
  counter during load.
- At 100%, staggered rounded-top vertical strips lift up and reveal the site in
  one smooth motion.
- Reduced-motion path is a clean fade with no decorative animation.
- No leaked rAF/timeline after teardown; existing completion event still fires
  and the site animates in as before.
