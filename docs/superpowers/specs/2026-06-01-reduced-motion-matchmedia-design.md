# Reduced-motion refactor: `timeScale(0)` freeze -> `gsap.matchMedia()`

Date: 2026-06-01
Branch: rework-02

## Problem

Reduced motion is currently handled globally in `src/experience/webgl.ts`:

```ts
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
if (reducedMotion.matches) {
  gsap.globalTimeline.timeScale(0)
  gsap.defaults({ duration: 0 })
}
```

`gsap.globalTimeline.timeScale(0)` pauses the global playhead. Every tween is a child of the global timeline, so any tween with an explicit `duration` (nearly all of them) is **frozen at its start value**. Intro/reveal animations start hidden (`opacity: 0`, `yPercent`, `scale`), so freezing pins them hidden forever. `gsap.defaults({ duration: 0 })` only affects tweens with no explicit duration, so it does very little in practice.

This is the root cause of a recurring class of bugs:

- Hero children stuck hidden -> needed a `gsap.set` + Web Animations API (WAAPI) workaround (`HomeRenderer.ts`)
- Nav stuck hidden -> same WAAPI workaround (`webgl.ts`)
- `EmptyRenderer` / `HomeRenderer` `#page-container` stuck at `opacity: 0`
- Preloader reduced-motion exit hang (commit `6a58c64`): a frozen tween's `onComplete` never fires, so a transition `Promise` never resolves

Every existing reduced-motion fix is a workaround fighting the global freeze. The CSS block in `global.css` (`@media (prefers-reduced-motion: reduce)`) only neutralizes CSS animations/transitions; it does nothing for GSAP, which writes inline styles via JS.

## Principle

Reduced motion means **skip the motion, land on the final visible state, fade in gently** -- never freeze at the pre-animation hidden state. Motion is controlled at each animation site, not by globally pinning the timeline.

Reduced-motion behavior (chosen): content lands in its final resting layout with **no transforms, slides, scrub, or scale**, and fades in **opacity-only, ~0.35s**. Scroll-triggered content still fades on scroll-enter (opacity only) -- it is not static.

## Two patterns

`gsap.matchMedia()` is the right tool for **persistent / ScrollTrigger / hover-bound** animations: it auto-reverts inline styles and ScrollTriggers when the media query flips or on teardown via `revert()`. It is awkward for **one-shot route transitions** that must resolve a `Promise`, so those keep a simple branch.

### Pattern 1 -- persistent & scroll/hover animations

For: Archives, Blog, TechStack hover-flip, Services description exit, CraftSection grid, CaseStudyDomManager scroll reveals, Pricing. (About already uses this pattern and is the exemplar.)

```ts
this._mm = gsap.matchMedia()

this._mm.add("(prefers-reduced-motion: no-preference)", () => {
  const split = new SplitText(el, { type: "lines" })
  gsap.set(split.lines, { yPercent: 110, autoAlpha: 0 })
  ScrollTrigger.create({
    trigger,
    onEnter: () => gsap.to(split.lines, { yPercent: 0, autoAlpha: 1, stagger: 0.08 }),
  })
  return () => split.revert() // cleanup fn -- runs on revert
})

this._mm.add("(prefers-reduced-motion: reduce)", () => {
  // land in final layout; opacity-only fade on scroll-enter (no transforms)
  gsap.set(el, { autoAlpha: 0 })
  ScrollTrigger.create({
    trigger,
    onEnter: () => gsap.to(el, { autoAlpha: 1, duration: 0.35 }),
  })
})
```

Key points:
- Only one branch runs, based on the current preference. If the preference flips at runtime, `matchMedia` reverts the active branch and runs the other.
- SplitText is not a GSAP animation, so `mm.revert()` does not clean it. Return a cleanup function from the `add()` callback that calls `split.revert()`.
- Under reduced motion the scroll reveal keeps its `ScrollTrigger` but animates opacity only (transform dropped).

### Pattern 2 -- one-shot route transitions

For: `transitionIn` / `transitionOut` in Home/Craft/Empty renderers, and the nav intro in `webgl.ts`. Keep a simple `prefersReducedMotion()` branch. The reduced branch sets the final state plus a short **GSAP** opacity fade. Now that the global freeze is removed, the Web Animations API workarounds (nav, hero) are deleted in favor of normal `gsap.to`.

```ts
if (prefersReducedMotion()) {
  gsap.set(els, { clearProps: "transform", autoAlpha: 1 })
  gsap.to(container, { autoAlpha: 1, duration: 0.35 })
  return Promise.resolve()
}
// ...full motion timeline...
```

## Shared helper + docs

- New `src/utils/motion.ts`:
  ```ts
  export const prefersReducedMotion = (): boolean =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ```
  Replaces the ~10 scattered inline `window.matchMedia("(prefers-reduced-motion: reduce)")` calls. Named export only (project convention).
- Update `CLAUDE.md`: the GSAP convention line currently says "gate animations on `prefers-reduced-motion` (see `webgl.ts` for the canonical pattern)". Repoint it to `src/utils/motion.ts` and the two patterns above.

## Scope

### Add `matchMedia` gating (currently freeze-only)

| Site | File | What it animates |
|---|---|---|
| Archives | `HomeRenderer.ts` (Archives, ~563-619) | ScrollTrigger split-line reveals + tooltip typewriter hover |
| Blog | `HomeRenderer.ts` (Blog, ~1216-1320) | ScrollTrigger title/desc/item reveals |
| TechStack | `HomeRenderer.ts` (TechStack, ~932-976) | hover-flip yPercent + clipPath (transform -> gate off under reduced) |
| Services | `HomeRenderer.ts` (Services, ~828-903) | description x/scale exit -- ensure reduced lands final, opacity only |
| CraftSection grid | `src/components/CraftSection.ts` (~86-200) | ScrollTrigger grid/image reveals + typewriter |
| Craft intro | `CraftRenderer.ts` `transitionIn` (~88-119) | one-shot intro timeline (Pattern 2) + item ScrollTriggers |
| CaseStudy reveals | `src/domManagers/CaseStudyDomManager.ts` (~37-161) | 8 ScrollTrigger reveal groups |
| Craft tooltip | `src/domManagers/CraftDomManager.ts` (~40-45) | typewriter hover (transform/opacity -> gate under reduced) |

### Simplify WAAPI -> GSAP

- `webgl.ts` nav intro (`animateInContent`, ~63-94): reduced branch uses `navEl.animate([...])`; replace with `gsap.to`.
- `HomeRenderer.ts` hero intro reduced branch (~1549): replace `sectionEl.animate([...])` with `gsap.to`.

### Remove

- The global `timeScale(0)` / `defaults({ duration: 0 })` block and its `change` listener in `webgl.ts` (~9-23). GSAP's built-in default tween duration is already 0.5, so removing `defaults({ duration: 0.5 })` is a no-op.

### Leave alone (already correct)

- Hover-disable gates that never wire motion under reduced motion: `ButtonLink.ts`, `WorkSection.ts`, `Cursor/Cursor.ts`.
- `Nav.ts` menu open/close (`buildReducedOpenTl` / `buildReducedCloseTl` already use instant `.set`) and scroll show/hide (duration 0 under reduced).
- `PreloaderManager.ts` (already lands visible).
- `HomeRenderer` About section (already uses `gsap.matchMedia()`).

These may switch to the `prefersReducedMotion()` helper for consistency, but their behavior does not change.

## Lifecycle / cleanup

Renderers are persistent singletons (`WebglEngine` holds one `HomeRenderer`, `CraftRenderer`, `EmptyRenderer`); `buildHtml()` recreates DOM content and nested component instances on each visit. DOM managers are per-page-load and destroyed on navigation out.

Rules:
- Each renderer/component/manager that gains a `matchMedia` holds it as a field (e.g. `_mm: gsap.MatchMedia`).
- Build gated animations inside `this._mm.add(...)`.
- Call `this._mm.revert()` in the existing `destroy()`. `revert()` kills the `mm`-owned tweens + ScrollTriggers and clears inline styles set inside it.
- SplitText created inside an `add()` callback is reverted via the cleanup function that callback returns.
- Because `buildHtml()` runs per visit, revert the previous `mm` (in `destroy()`) before creating a new one. Existing `destroy()` chains (e.g. `HomeRenderer.destroy()` calls `services.destroy()`, `blog.destroy()`, etc.) already cover this; we extend each with its `mm.revert()`.
- Existing redundant manual kills for `mm`-owned tweens/triggers can be removed where `mm.revert()` now covers them, but keep non-`mm` cleanup (scene disposal, RAF removal, splits used outside `mm`) intact. Prefer minimal change: add `mm.revert()` alongside existing kills rather than aggressively deleting.

## Verification

- Unit (`tests/unit`): add a small test for `prefersReducedMotion()` (matchMedia is mockable in jsdom). No other pure logic is extracted.
- E2E (`tests/e2e/navigation.spec.ts`): add reduced-motion assertions with Playwright `reducedMotion: "reduce"`:
  - Home `#page-container` lands visible (`opacity: 1`), no transition hang.
  - 404 / empty route lands visible.
  - Key sections (hero, a scroll-reveal section) reach `opacity: 1` and have no residual transform.
  - Navigating home -> craft -> case study -> 404 completes without hang.
- A11y (`tests/accessibility.test.ts`): run axe-core, confirm no regressions.
- Manual: home, craft, a case study, and 404 under OS reduced-motion.

## Out of scope

- Redesigning any animation's full-motion (no-preference) behavior.
- Unrelated refactoring of renderer/DOM-manager structure.
- Migrating the one-shot transitions into `matchMedia` (kept as simple branches by design).
