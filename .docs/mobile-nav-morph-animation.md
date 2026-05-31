# Mobile nav morph animation

## Goal

Replace the current mobile-nav open transition (clip-path bg reveal + partial char stagger) with:

1. A morphing "frame" that visually grows from the hamburger button's bordered shape into the full panel rectangle (asymmetric corners), with the panel background filling in lockstep.
2. A complete two-group item stagger inside the panel: every visible item animates in, not just the first three nav links.

## Current behavior (and why it is wrong)

`src/components/NavMenu.ts`:

- `data-mobile-nav-bg` uses a `clip-path` reveal from the top-right corner.
- `SplitText` is applied to elements matching `[data-main-nav-mobile-label]`. That attribute lives on the `<p>` inside the first three nav links only.

`src/components/NavMenu.astro`:

- The "Get in Touch" link uses a `<span>` with no `data-main-nav-mobile-label` attribute, so its text never animates.
- The Socials section ("Socials" heading + Twitter/LinkedIn/Instagram) has no animation hooks at all.

Result: a clip-path reveal followed by char stagger on 3 of the 8 visible items. Half the panel just pops in.

## Design

### Morphing frame

A new `<div data-mobile-nav-frame>` rendered inside `data-mobile-nav-panel` in `NavMenu.astro`:

- Style: `fixed`-equivalent positioning (absolute relative to the fixed panel container), `border border-[#373737]/50`, `bg-neutral-800`, `pointer-events-none`.
- z-index: below `data-mobile-nav-content`, above the page.
- Replaces the standalone `data-mobile-nav-bg` element. The frame is the panel background.

#### Initial state (closed)

Computed at open time (button position can change with viewport size). At the start of every open:

- Measure the toggle button via `getBoundingClientRect()`.
- Set frame `top`, `left`, `width`, `height` to the button rect.
- Set `border-radius: 50%` (matches the button's `rounded-full`).
- `autoAlpha: 0` (hamburger button's own border is visible at this point; frame is invisible).

#### Final state (open)

- `top: 16px`, `left: 20px`, `width: viewport.width - 40px`, `height: viewport.height - 64px`. (Matches the panel's `top-4 right-5 left-5 h-[calc(100vh-4rem)]` layout.)
- `border-top-left-radius: 10px`
- `border-top-right-radius: 24px`
- `border-bottom-left-radius: 10px`
- `border-bottom-right-radius: 10px`
- `autoAlpha: 1`

#### Morph tween

- Duration: 0.6s, ease `power3.inOut`.
- Animates: `top`, `left`, `width`, `height`, four per-corner border-radius props, `autoAlpha` (0 → 1 over the first 0.05s, so the handoff from button border to frame is sub-perceptible).
- Hamburger button border fades out (`borderColor` opacity → 0) over the same first 0.05s as a crossfade.

Width/height/top/left animation is chosen over a transform scale because scaling distorts the 1px border thickness. The frame contains no children, so the layout cost is minimal for the 0.6s duration.

### Panel content additions

In `src/components/NavMenu.astro`:

- Add `data-main-nav-mobile-label` attribute to the "Get in Touch" `<span>` so it joins the char-split group.
- Wrap the socials block in `<div data-mobile-nav-socials>`.
- Add `data-mobile-nav-social-item` to:
  - The "Socials" heading `<div>`.
  - Each of Twitter / LinkedIn / Instagram `<div>`s.

Content stays at its existing position. Items start `autoAlpha: 0`, so they are invisible until their stagger fires. No clipping needed; they reveal naturally on top of the morphed frame.

### Nav link char stagger (existing pattern, extended)

`SplitText` runs on every element with `[data-main-nav-mobile-label]`. After the markup change above, this matches 5 elements: Home, Work, Craft, Journal, Get in Touch.

- Init: each char `display: inline-block`, `yPercent: 110`, `autoAlpha: 0`.
- Tween: `yPercent: 0`, `autoAlpha: 1`, duration `0.45s`, ease `power2.out`, stagger `0.02s`.

### Socials slide-up (new pattern)

`data-mobile-nav-social-item` items (4 total) animate as whole blocks (no char split).

- Init: `yPercent: 30`, `autoAlpha: 0`.
- Tween: `yPercent: 0`, `autoAlpha: 1`, duration `0.4s`, ease `power2.out`, stagger `0.06s`.

### Timeline structure

A single paused timeline returned by `buildMenuTimeline`:

| Position (s) | Tween |
|------:|-------|
| 0.00 | Frame morph (size, corners, `autoAlpha`) — 0.6s |
| 0.00 | Hamburger button border `borderColor` opacity → 0 — 0.05s |
| 0.36 | Nav link chars stagger in — 0.45s per char, stagger 0.02s |
| 0.56 | Socials items stagger in — 0.4s per item, stagger 0.06s |

Total duration is governed by the last nav link char (Home + Work + Craft + Journal + Get in Touch ≈ 32 chars at 0.02s stagger): last char starts at `0.36 + 31 * 0.02 ≈ 0.98s` and ends at `~1.43s`. Last socials item ends at `0.56 + 3 * 0.06 + 0.4 = 1.14s`. End-to-end: ~1.4s.

If 1.4s feels too long during implementation, the lever is char stagger: tightening from `0.02 → 0.015` cuts ~0.16s. Document the chosen final value when implementing.

Lifecycle callbacks (existing, preserved):

- `onStart`: `panel.hidden = false`, remove `pointer-events-none` class.
- `onReverseComplete`: `panel.hidden = true`, add `pointer-events-none` class.

### Close

`menuTl.reverse()` is the entire close path. The frame shrinks back to the hamburger rect, chars drop, socials drop, hamburger border re-fades in. No separate close timeline.

### Reduced motion

If `window.matchMedia("(prefers-reduced-motion: reduce)").matches`:

- Skip the morph: frame snaps to final state at `t=0`.
- Skip the staggers: items fade in via `autoAlpha` 0 → 1 over 0.2s, no `yPercent` movement.
- Build a separate reduced-motion timeline in `buildMenuTimeline`; chosen via a feature check at init.

## Files touched

### `src/components/NavMenu.astro`

- Remove `<div data-mobile-nav-bg>` (its role moves to the frame).
- Add `<div data-mobile-nav-frame>` as a sibling positioned ahead of `data-mobile-nav-content` in stacking order.
- Add `data-main-nav-mobile-label` to the "Get in Touch" span.
- Wrap socials in `<div data-mobile-nav-socials>`.
- Add `data-mobile-nav-social-item` to socials heading and each social link.

### `src/components/NavMenu.ts`

- Replace `panelBg` handle with `frame` handle (`data-mobile-nav-frame`).
- Remove `CLOSED_CLIP` / `OPEN_CLIP` constants.
- In `initNavMenu`: enumerate split labels (5 elements) and socials items (4 elements). Receive the toggle button element as a new parameter so the morph "from" rect can be measured at open time.
- In `buildMenuTimeline`: rebuild as morph + two stagger groups per the timeline table above. Add a reduced-motion branch.
- The "from" rect must be re-measured each open (viewport changes between opens). Move the measurement into the timeline's `onStart`, or accept that the timeline must be rebuilt on each open (cheaper to re-measure inside `onStart` and re-set the frame's start props before play).

### `src/components/Nav.astro`

- Pass `toggle` element through to `initNavMenu` (one-line change to the existing `initNavMenu(nav, { panel, panelBg })` call signature → `initNavMenu(nav, { panel, frame, toggle })`).

## Non-goals

- No change to the hamburger toggle's cross morph (already rebuilt in commit `f6aa84b`).
- No change to desktop nav.
- No change to the close keybinding, click-outside, or matchMedia close behavior.
- No new GSAP plugin (no MorphSVG, no Flip plugin).

## Open implementation questions (for the plan phase)

- Exact stacking order between frame and content inside `data-mobile-nav-panel`: the panel container already provides positioning; frame and content should both be children, with content rendered after frame for natural z-order.
- Whether to re-measure the button rect on resize while the menu is closed (probably not — measure at open time is sufficient since the panel re-opens trigger fresh measurements).
- Whether the hamburger button border crossfade is visible enough to matter, or can be dropped for simplicity.
