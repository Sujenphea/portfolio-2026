# Hero "one sentence → reveal" entrance

## Context

The home hero (`src/components/HeroSection.astro`) already has a coordinated
post-preloader entrance (`HomeRenderer.transitionIn()`): the title flips in per
letter, then the image-card stack deals in, then a supporting wave reveals the
description, the "Frontend" / "Developer" labels, and the location pill.

This spec adds a more deliberate entrance for the **stack + flanking words**. On
desktop the two words `Frontend` (left of the stack) and `Developer` (right of
the stack) start joined onto one centered line, reading as the single phrase
**"Frontend Developer"** over a clipped, invisible stack. The phrase then splits
outward to the words' real home positions while the stack's clip opens from a
center seam and the cards deal out into their resting fan. The read: a tagline
that "unzips" to reveal the work between the two words.

The join is the **initial state** (set, not animated). The animation is the
split + reveal.

## Scope and gating

- **Desktop only** — runs when `(min-width: 1024px)` AND `(hover: hover)` AND not
  `(prefers-reduced-motion: reduce)`. This mirrors how `HeroImageStack`'s hover
  interactivity is already gated (`_syncInteractivity`).
- **Mobile / non-hover** — the hero layout is a vertical stack (Frontend → images
  → Developer, each on its own row); there is no left/right sentence to form. Keep
  today's behaviour: cards fade/scale in and the labels reveal in the supporting
  wave.
- **Reduced motion** — everything snaps to its final visible state instantly (the
  existing reduced-motion branch in `transitionIn()` already handles this; the new
  path must not break it).

## Choreography (desktop)

Offsets are from the entrance start (same clock as the existing title flip and
nav reveal).

1. **Initial state (gsap.set, not animated):**
   - `Frontend` and `Developer` translated (x and y) onto one shared, centered
     line on the stack's vertical midline, forming "Frontend Developer".
   - `[data-hero-stack]` clipped to a thin center seam (`clip-path: inset(...)`),
     cards collapsed at center, `autoAlpha: 0`.
2. **~0.9s** — the joined phrase fades in at center and holds a short beat
   (~0.35s) so it reads as one phrase. (Starts after the title flip leads.)
3. **~1.4s** — the two words split outward, tweening back to their real home
   positions (`x:0, y:0`); in sync, the stack clip opens from the seam to full
   width and the 5 cards deal out from the center with a center-card-first
   stagger into the existing `RESTING` offsets, fading/scaling in. Duration
   ~0.8s.
4. Nav settles after, as today.

## Architecture

### New: `HeroImageStack.animateIn(): gsap.core.Timeline | null`

Owns the entire desktop choreography and returns a timeline the caller drops
into the master entrance timeline (same contract as
`HeroTitleCubes.animateIn()`).

- **Returns `null`** when the desktop/hover/motion gate is not satisfied, so the
  caller falls back to the simple reveal.
- **Measured join positions** — at call time (layout settled, post-preloader)
  read `getBoundingClientRect()` for `[data-hero-left-text]`,
  `[data-hero-right-text]`, and `[data-hero-stack]`. Compute each word's translate
  so the two render as a centered phrase on the stack's vertical midline.
  Measuring (not hardcoding) keeps it correct across the lg/xl breakpoints. Reuse
  the spacing logic style already present in `_computeTextPush()` (rect math +
  `gsap.getProperty(el, "x")`).
- **Seam clip** — animate `clip-path` on `[data-hero-stack]` from a center slit to
  full, then **clear it to `none`** on completion so the hover fan-out (which
  intentionally overflows the container, `overflow-visible`) is not clipped.
- **Card deal** — cards start `autoAlpha:0`, collapsed at the seam center; tween
  to the existing `RESTING` offsets (via the existing `_applyResting` target
  values) with a center-out stagger.
- **Handoff** — on completion, words are at `x:0, y:0` and cards at clean
  `RESTING`, then `willChange` is cleared. This leaves the exact state the hover
  handlers expect.

### Hover handoff gate (in `HeroImageStack`)

The entrance animates the **same props** the hover uses (word `x/y`, card
`x/y/rotate`), so the hover must not attach mid-entrance.

- Add an internal `_entranceDone` flag (default `false`; `true` immediately when
  the gate is not satisfied, i.e. when there is no entrance to wait for).
- `_syncInteractivity()` only attaches pointer listeners once `_entranceDone` is
  true (in addition to the existing hover/desktop/motion checks).
- `animateIn()` sets `_entranceDone = true` in its `onComplete` and re-runs
  `_syncInteractivity()` so hover wires up cleanly afterwards.

### Caller changes (`HomeRenderer.transitionIn()`)

- Call `this._heroStack?.animateIn()`; if it returns a timeline, `tl.add(...)` it
  at the appropriate offset and **remove the labels from the beat-3 supporting
  wave** (they are now owned by the stack entrance) and **remove the standalone
  card deal** (also owned by the stack entrance).
- If it returns `null`, keep today's path: card fade/scale beat + label reveal in
  the supporting wave.
- The reduced-motion branch is unchanged (still snaps labels, cards, stack
  visible).

## Files touched

- `src/components/HeroSection.ts` — new `animateIn()` on `HeroImageStack`; hover
  handoff gate (`_entranceDone`).
- `src/experience/renderers/HomeRenderer.ts` — call `animateIn()`, branch the
  beat-3 wave so labels/cards are not double-animated.
- No markup change: existing `data-hero-stack`, `data-hero-card`,
  `data-hero-left-text`, `data-hero-right-text` hooks suffice.

## Risks / edge cases

- **Clip vs overflow** — the stack is `overflow-visible` so hover can fan cards
  past the container. The seam clip must be fully cleared (`clip-path: none`)
  before hover is enabled, or the fan-out will be cut off.
- **Measure timing** — positions are read after the preloader hides; layout is
  settled by then. If a resize happens mid-entrance (rare), the in-flight tween
  keeps its measured targets; the post-entrance resting/hover state is
  recomputed by existing handlers.
- **Double-animation** — labels and cards must be removed from the old beats when
  the entrance timeline owns them; otherwise two tweens fight on the same props.
- **Interruption** — if the route transitions out mid-entrance, the master
  timeline is killed (existing `_heroIntroTl?.kill()`); `animateIn()`'s timeline
  is part of it, so it dies with the parent. `clip-path` could be left mid-open;
  `enable()`/`buildHtml()` rebuilds the stack, so this self-heals on re-entry.

## Verification

1. `npm run dev`, load `/` on a desktop viewport (≥1024px) with a mouse. After
   the preloader: title flips in, "Frontend Developer" reads as one centered
   phrase, holds, then splits as the cards deal out from the seam into the fan.
2. After entrance, hover the stack: cards fan out and words push aside as before
   (no jump, no clipped cards).
3. Mobile viewport (or DevTools no-hover emulation): cards fade/scale in, labels
   reveal in the supporting wave; no join/split.
4. DevTools reduced-motion emulation: full hero appears instantly, no animation,
   not blank.
5. `npm run test:run` and `npx tsc --noEmit` (expect only the pre-existing
   unrelated errors in `CaseStudyDomManager.ts`, `accessibility.test.ts`,
   `cursor.test.ts`).
