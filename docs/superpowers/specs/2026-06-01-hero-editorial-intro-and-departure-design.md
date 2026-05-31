# Hero editorial intro (3-beat settle) + sticky departure

## Context

The home hero already has a coordinated post-preloader entrance
(`HomeRenderer.transitionIn()`): a per-letter title cube flip, a "sentence
reveal" where `Frontend` / `Developer` start joined as one centered phrase over a
clipped image stack then split outward as the cards deal out, and a supporting
wave (description, location, nav).

The most recent retiming pushed everything snappy (`expo.out`, tight overlaps,
~1.5s). On review that read as **too sudden, no editorial feel** — it optimized
for snappy, which is the opposite of the site's tone. That retiming was reverted;
the hero is back at the ~2.7s two-phase-word version (commit `c1928f4`).

### Tone (from the site's voice, type, motion)

- Voice: "I build sites that move. And land. And last." Three-beat, declarative,
  every word load-bearing. Confident without selling. Restraint over showing off.
- Type: PPNeueMontreal, modernist display scale, tight tracking, uppercase hero.
  Editorial discipline.
- Color: warm cream + soft black (`#1d1d1d`). Paper, not screen.
- Motion already present: char-stagger reveals, sentence reveal, Lenis smooth
  scroll, persistent WebGL canvas, magnetic morphing cursor. Eases lean
  `power3.out` / `power2.out` — slow start, fast middle, soft landing. **No
  springs, no elastic, no bounce.**

The fix is NOT a new mechanic. It is: fewer beats, longer durations, and **real
holds** (stillness) between beats so the intro breathes like the copy. Plus an
optional editorial scroll applied to the hero's *departure*, not its entrance —
scrubbing the entrance would make the user work to watch the hero land, which
fights "confident without selling."

## Part 1 — The 3-beat settle (entrance, auto-play)

Re-pace the existing entrance timeline to mirror the copy. Same eases, same
choreography, slower and with gaps. The motion vocabulary is unchanged
(`power3.out` / `power2.out`); only durations, staggers, and inter-beat holds
change.

| Beat | Copy | What moves | Offset → end |
|------|------|-----------|--------------|
| **move** | the name arrives | `SUJEN PHEA` cube flip-in, slow stagger | 0.0 → ~1.1s |
| _hold_ | | stillness (~0.3s) | |
| **land** | it comes down and stops | joined phrase splits, stack settles to rest, cards deal out | ~1.4 → ~2.3s |
| _hold_ | | stillness (~0.25s) | |
| **last** | composition locks | description lines, labels (when not stack-owned), location, nav settle quietly | ~2.55 → ~3.2s |

Total ~3.2s.

### Concrete timing changes

- **Title** (`HeroTitleCubes.animateIn`): cube flip duration `0.7` kept (it is
  already a soft settle); stagger `0.04` (revert the `0.03` snappy value).
- **Stack reveal** (`HeroImageStack.animateIn`):
  - phrase fade-in: `0.45` (brief read), no change in ease (`power2.out`).
  - card deal: duration `0.7`, stagger `0.07`, ease `power3.out` (revert from the
    `0.55` / `0.04` / `expo.out` snappy values).
  - word split: keep the two-phase resolve (horizontal snap then vertical
    settle), but ease back to `power3.out` / `power3.inOut`, durations `~0.5` /
    `0.6`. No `expo`.
- **Master timeline** (`HomeRenderer.transitionIn`):
  - title at `0`.
  - stack timeline added at `~1.4` (after the title lands AND a ~0.3s hold), not
    `0.9`. This gap is the single most important change — today the beats overlap
    with no rest.
  - supporting wave (desc / location, and labels when the stack does not own
    them) at `~2.55`, after the stack settles plus a ~0.25s hold. Durations `0.7`,
    eases `power3.out` / `power2.out`.
- **Nav** (`webgl.ts animateInContent`): delay back to `~2.55` so it settles in
  the "last" beat with the supporting wave. Ease `power3.out`, duration `0.7`.

## Part 1b — Reduced motion (a designed experience, not a hard pop)

`prefers-reduced-motion: reduce` means *reduce*, not *eliminate*. A hard
all-at-once snap is jarring in its own way. The intentional treatment:

- **No transforms, no scrub, no pin** — no cube flips, no sentence-split, no card
  deal, no recede. All movement removed.
- **One gentle opacity-only fade** — replace the instant snap with a single short
  `autoAlpha 0 → 1` (~0.35s, `power1.out`) on the whole hero composition. Opacity
  fades are widely accepted as safe under reduced-motion and read as calm rather
  than abrupt. No `y`, `x`, `scale`, or `clip` anywhere on this path.
- **Final layout from the start** — words sit in their real home positions (never
  the joined phrase, which is a motion device); cards in their resting fan. The
  user sees the normal, finished hero, simply faded up.
- Implementation: the existing reduced-motion branch in `transitionIn()` already
  short-circuits and sets things visible; change it from an instant `gsap.set(...
  autoAlpha: 1)` to a single `gsap.from(... autoAlpha: 0, duration: 0.35)` on the
  section/inner so it fades instead of pops. Nav likewise fades (opacity only) in
  `webgl.ts` instead of snapping. The stack/title `animateIn()` already return
  `null` under reduced motion, so no transform path runs.

## Part 1c — Mobile / touch (designed for the vertical layout)

Mobile is not a small desktop. The hero stacks vertically (Frontend → images →
Developer, each its own row), there is no left/right sentence to form, and there
is no hover. So the desktop choreography does not apply — but the *spirit* (the
3-beat, slow-settle pacing) does.

- **No sentence-join** (meaningless vertically) and **no sticky departure**
  (scroll-jacking the first screen is worst on mobile: thumb scrolling, small
  viewport, less patience). Hero stays `min-h-screen`, normal flow.
- **A real vertical entrance**, same unhurried pacing and eases (`power3.out`):
  1. **move** — title rises in (the whole-title `y/autoAlpha` rise fallback, since
     the per-letter cube flip is hover-gated and returns `null` on touch).
  2. _hold_
  3. **land** — the image stack fades + scales up as one block.
  4. _hold_
  5. **last** — description lines, labels, location settle in.
- This is exactly the `stackTl === null` fallback path in `transitionIn()`, but
  re-paced with the same inter-beat holds as desktop so it feels deliberate, not
  hurried. Labels are revealed in the supporting wave here (the stack reveal does
  not own them on this path).
- Gating is by the same media queries the hover/stack code already uses
  (`(min-width: 1024px)`, `(hover: hover)`), so the touch path is reached
  naturally when `animateIn()` returns `null`.

## Part 2 — The sticky departure (scroll)

Editorial scroll applied to the hero's exit. After the settle plays, the hero
holds pinned for ~0.8 screen of scroll while the locked composition gently
recedes, then releases into the Intro section below. Paper that holds, then turns.

### Markup (`HeroSection.astro`)

- The hero `<section data-hero-section>` becomes tall on desktop: add a
  responsive min-height of ~180vh at `lg+` (e.g. `lg:min-h-[180vh]`). Keep
  `min-h-screen` / current height on mobile.
- The inner container (`sectionInnerCSS` wrapper, the `<div>` directly inside the
  section) becomes sticky at `lg+`: `lg:sticky lg:top-0 lg:h-screen` plus the
  flex/centering it already needs so the composition stays vertically centered
  while pinned. Add a `data-hero-inner` hook for the ScrollTrigger target.
- No change to the inner card/word/title hooks.

### Behaviour (`HomeRenderer`)

- After `onEnterCompleted()` re-starts Lenis (`DefaultRenderer.ts:88`), build a
  scrubbed `ScrollTrigger` on `[data-hero-section]`:
  - `trigger: section`, `start: "top top"`, `end: "bottom bottom"`, `scrub: true`.
  - Animates `[data-hero-inner]`: `scale 1 → 0.92`, `autoAlpha 1 → 0.6`, slight
    upward `y` drift (e.g. `-40px`), `power1.out`.
- The departure trigger is created in a dedicated method (e.g.
  `_buildHeroDeparture()`) called once the entrance is done, NOT inside
  `transitionIn()` (which runs while Lenis is stopped).
- Store the trigger; `kill()` it in `destroy()` and on route-out. The existing
  `resize()` already calls `ScrollTrigger.refresh()`.
- **Gating**: only create the trigger when `(min-width: 1024px)` matches AND not
  `prefers-reduced-motion`. On mobile / reduced-motion the hero stays plain
  height with no pin and no recede (see Parts 1b and 1c). The taller
  `lg:min-h-[180vh]` and `lg:sticky` markup is itself behind the `lg` breakpoint,
  so mobile keeps `min-h-screen` with no sticky inner regardless of JS.

### Interaction with existing hover

The departure animates `[data-hero-inner]` (scale/opacity/y of the whole inner
block). The stack hover animates individual cards/words. These are different
targets and properties, so they do not conflict. The hover handoff gate
(`_entranceDone`) is unaffected.

## Files touched

- `src/components/HeroSection.astro` — taller section at lg+, sticky inner,
  `data-hero-inner` hook.
- `src/components/HeroSection.ts` — revert the snappy timing values in the two
  `animateIn()` methods to the softer editorial values above.
- `src/experience/renderers/HomeRenderer.ts` — re-paced master timeline with
  inter-beat holds; new `_buildHeroDeparture()` ScrollTrigger built after enter,
  killed in `destroy()`.
- `src/experience/webgl.ts` — nav delay back to the "last" beat (~2.55s).

## Risks / edge cases

- **Pin vs. Lenis**: the departure trigger must be built only after Lenis is
  started (post `onEnterCompleted`). Building during the stopped-scroll entrance
  would compute wrong start/end.
- **Route re-entry**: `enable()` rebuilds the hero and `scrollTo(0)`; the
  departure trigger must be killed on leave and rebuilt on re-enter, or it leaks /
  doubles. Guard creation so only one exists.
- **Resize / breakpoint cross**: crossing the lg boundary changes whether the pin
  should exist. `ScrollTrigger.refresh()` runs on resize; additionally re-evaluate
  the lg gate on resize and create/kill the trigger accordingly.
- **Sticky height**: a `180vh` section with a `100vh` sticky inner gives ~80vh of
  scrub. If the Intro section relies on the hero being exactly one screen
  anywhere, verify it still flows.
- **Over-recede**: `autoAlpha → 0.6` (not 0) and `scale → 0.92` (not smaller) keep
  it a gentle turn, not a disappear. Tune live.

## Verification

1. `npm run dev`, desktop ≥1024px. After preloader: the 3-beat settle plays —
   name arrives, holds, phrase splits + stack settles, holds, supporting copy +
   nav settle. Unhurried (~3.2s), soft landings, no sudden snaps.
2. Scroll down: the hero holds pinned and the composition gently recedes
   (scale/fade/drift) over ~0.8 screen, then releases into Intro. Scrubbing back
   up reverses it smoothly.
3. After entrance, hover the stack: cards fan out, words push aside as before (no
   conflict with the departure transform).
4. Mobile / DevTools no-hover: plain hero height, simple reveal, no pin, no
   recede.
5. DevTools reduced-motion: hero appears instantly, no pin, not blank.
6. Navigate away and back: no duplicate ScrollTrigger, no leaked pin; hero
   re-enters cleanly.
7. `npm run test:run` and `npx tsc --noEmit` (expect only the pre-existing
   unrelated errors in `CaseStudyDomManager.ts`, `accessibility.test.ts`,
   `cursor.test.ts`).
