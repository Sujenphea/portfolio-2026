# Reduced-motion matchMedia Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the global `gsap.globalTimeline.timeScale(0)` reduced-motion freeze with per-site gating so content lands visible and fades in gently under reduced motion, instead of freezing hidden.

**Architecture:** Two patterns. (1) Persistent / ScrollTrigger animations use `gsap.matchMedia()` with `no-preference` (full motion) and `reduce` (opacity-only) branches, reverted via `mm.revert()` in `destroy()`. (2) One-shot route transitions keep a simple `prefersReducedMotion()` branch that sets final state + a short GSAP opacity fade. The global freeze and the Web Animations API workarounds it forced are removed.

**Tech Stack:** Astro 5, TypeScript, GSAP 3.13 (ScrollTrigger, SplitText, matchMedia), Vitest (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-06-01-reduced-motion-matchmedia-design.md`

**Ordering note:** Task 2 removes the global freeze. Between Task 2 and Tasks 5-9, scroll/scrub sections on craft/case-study/home will play full motion under reduced motion (visible, not broken — just not yet respecting the preference). This is an acceptable intermediate state on a feature branch and is resolved by the gating tasks.

---

## File Structure

- Create: `src/utils/motion.ts` — `prefersReducedMotion()` helper (single responsibility: read the media query).
- Create: `tests/unit/motion.test.ts` — unit test for the helper.
- Modify: `src/experience/webgl.ts` — remove global freeze; simplify nav intro.
- Modify: `src/experience/renderers/HomeRenderer.ts` — hero intro reduced branch (WAAPI→GSAP), container reveal helper, Blog `matchMedia`, Services scale fix.
- Modify: `src/experience/renderers/CraftRenderer.ts` — one-shot transition reduced branch.
- Modify: `src/experience/renderers/EmptyRenderer.ts` — use helper (behavior unchanged).
- Modify: `src/components/CraftSection.ts` — `matchMedia` gating for parallax/fade/lines.
- Modify: `src/domManagers/CaseStudyDomManager.ts` — `matchMedia` gating for reveals + transition branch.
- Modify: `tests/e2e/navigation.spec.ts` — reduced-motion guards.
- Modify: `CLAUDE.md` — repoint the reduced-motion convention to `motion.ts`.

---

## Task 1: `prefersReducedMotion()` helper

**Files:**
- Create: `src/utils/motion.ts`
- Test: `tests/unit/motion.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/unit/motion.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from "vitest"
import { prefersReducedMotion } from "../../src/utils/motion"

describe("prefersReducedMotion", () => {
  afterEach(() => vi.restoreAllMocks())

  it("returns true when the reduce query matches", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList)
    expect(prefersReducedMotion()).toBe(true)
  })

  it("returns false when the reduce query does not match", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList)
    expect(prefersReducedMotion()).toBe(false)
  })

  it("queries the reduce media feature", () => {
    const spy = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false } as MediaQueryList)
    prefersReducedMotion()
    expect(spy).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)")
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/motion.test.ts`
Expected: FAIL — cannot resolve `../../src/utils/motion`.

- [ ] **Step 3: Write minimal implementation**

`src/utils/motion.ts`:
```ts
/** True when the user has requested reduced motion. */
export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/motion.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/utils/motion.ts tests/unit/motion.test.ts
git commit -m "feat: motion - prefersReducedMotion helper"
```

---

## Task 2: Remove the global freeze + simplify nav intro

**Files:**
- Modify: `src/experience/webgl.ts:9-23` (global block), `src/experience/webgl.ts:63-94` (nav intro)

- [ ] **Step 1: Remove the global freeze block**

Delete lines 9-23 (the comment + the `reducedMotion` const + the `if` + the `addEventListener("change", ...)`). Replace the import-adjacent block so the top of the file is just the imports. Remove the now-unused module-level `reducedMotion` const.

GSAP's built-in default tween duration is already `0.5`, so removing `gsap.defaults` is a no-op.

- [ ] **Step 2: Add the helper import**

At the top of `src/experience/webgl.ts`, add:
```ts
import { prefersReducedMotion } from "../utils/motion"
```

- [ ] **Step 3: Replace the nav intro reduced branch (WAAPI → GSAP)**

In `animateInContent()`, replace the `if (reducedMotion.matches) { ... } else { ... }` block with:
```ts
if (prefersReducedMotion()) {
  // land visible in final layout, then a single opacity-only fade
  gsap.set([navEl, navBrandEl, ...navItemEls].filter(Boolean), {
    clearProps: "transform",
    autoAlpha: 0,
  })
  gsap.to([navEl, navBrandEl, ...navItemEls].filter(Boolean), {
    autoAlpha: 1,
    duration: 0.35,
    ease: "power2.out",
  })
} else {
  gsap.set(navEl, { autoAlpha: 0 })
  gsap.set([navBrandEl].filter(Boolean), { y: -16, autoAlpha: 0 })
  gsap.set(navItemEls, { y: -16, autoAlpha: 0 })

  // settles in last, in the hero's "last" beat with the supporting wave
  gsap.to(navEl, { autoAlpha: 1, duration: 0.01, delay: 2.55 })
  gsap.to(navBrandEl, { y: 0, autoAlpha: 1, duration: 0.7, ease: "power3.out", delay: 2.55 })
  gsap.to(navItemEls, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.06, ease: "power3.out", delay: 2.55 })
}
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i "webgl.ts" || echo "no webgl errors"`
Expected: `no webgl errors`.

- [ ] **Step 5: Commit**

```bash
git add src/experience/webgl.ts
git commit -m "refactor: webgl - drop global timeScale(0) freeze, nav intro via GSAP"
```

---

## Task 3: One-shot transitions — hero, home container, empty, craft

**Files:**
- Modify: `src/experience/renderers/HomeRenderer.ts` (container reveal ~1494-1497; hero reduced branch ~1546-1555)
- Modify: `src/experience/renderers/EmptyRenderer.ts` (transitionIn reduced branch)
- Modify: `src/experience/renderers/CraftRenderer.ts` (transitionIn)

- [ ] **Step 1: Add the helper import to all three renderers**

Add to each file's imports:
```ts
import { prefersReducedMotion } from "../../utils/motion"
```

- [ ] **Step 2: HomeRenderer container reveal — use helper**

Replace the container-reveal block (currently using `window.matchMedia(...)` inline) with:
```ts
// reset elements hidden by a previous transitionOut. Reveal the container:
// a gsap.to() tween would freeze under a paused timeline, so set immediately
// under reduced motion.
const reducedMotion = prefersReducedMotion()
gsap.killTweensOf(Properties.routeManager.domContainer)
if (reducedMotion) gsap.set(Properties.routeManager.domContainer, { autoAlpha: 1 })
else gsap.to(Properties.routeManager.domContainer, { autoAlpha: 1, duration: 0.2 })
```
Ensure the later hero reduced-motion branch reuses this same `reducedMotion` const (do not redeclare it).

- [ ] **Step 3: HomeRenderer hero reduced branch — WAAPI → GSAP**

Replace `sectionEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: "ease-out" })` with:
```ts
gsap.fromTo(sectionEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: "power2.out" })
```
Keep the surrounding `gsap.set([...], { clearProps: "transform", autoAlpha: 1 })` and `return Promise.resolve()`.

- [ ] **Step 4: EmptyRenderer — use helper + GSAP fade**

In `transitionIn`, replace the inline `window.matchMedia(...)` check and its WAAPI fade with:
```ts
if (prefersReducedMotion()) {
  gsap.set(pageContainer, { autoAlpha: 1 })
  return Promise.resolve()
}
```
(`#page-container` defaults to `opacity-0`; the prior page's transitionOut already faded it. An immediate set is sufficient — no extra fade needed for the bare 404.)

- [ ] **Step 5: CraftRenderer transitionIn — add reduced branch (Pattern 2)**

In `CraftRenderer.transitionIn`, immediately after the `if (!sectionEl) return Promise.resolve()` line and before `this._introTl?.kill()`, insert:
```ts
if (prefersReducedMotion()) {
  sectionEl.classList.remove("opacity-0")
  const descEl = root.querySelector<HTMLElement>("[data-craft-desc]")
  gsap.set([sectionEl, titleEl, countEl, descEl].filter(Boolean), {
    clearProps: "transform,rotate",
    autoAlpha: 1,
  })
  gsap.set(itemEls, { clearProps: "transform", autoAlpha: 1 })
  return Promise.resolve()
}
```
This lands the craft intro visible without the title/desc/item slide or the per-item scroll reveals. (`titleEl`, `countEl`, `itemEls` are already in scope from the lines above.)

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -iE "HomeRenderer|EmptyRenderer|CraftRenderer" || echo "no renderer errors"`
Expected: `no renderer errors`.

- [ ] **Step 7: Commit**

```bash
git add src/experience/renderers/HomeRenderer.ts src/experience/renderers/EmptyRenderer.ts src/experience/renderers/CraftRenderer.ts
git commit -m "refactor: renderers - one-shot transitions land visible via helper"
```

---

## Task 4: E2E reduced-motion guards

**Files:**
- Modify: `tests/e2e/navigation.spec.ts`

- [ ] **Step 1: Add a reduced-motion describe block**

Append to `tests/e2e/navigation.spec.ts` (adjust `BASE` / nav-selector imports to match the existing file's conventions — reuse the helpers already defined at the top of that spec):
```ts
test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" })

  test("home lands visible and does not hang", async ({ page }) => {
    await page.goto("/")
    const container = page.locator("#page-container")
    await expect(container).toBeVisible()
    await expect(container).toHaveCSS("opacity", "1")
  })

  test("404 lands visible", async ({ page }) => {
    await page.goto("/this-route-does-not-exist")
    const container = page.locator("#page-container")
    await expect(container).toBeVisible()
    await expect(container).toHaveCSS("opacity", "1")
  })

  test("navigating home -> craft completes without hang", async ({ page }) => {
    await page.goto("/")
    await page.locator('a[href="/craft"]').first().click()
    await expect(page).toHaveURL(/\/craft/)
    await expect(page.locator("#page-container")).toHaveCSS("opacity", "1")
  })
})
```

- [ ] **Step 2: Run the reduced-motion E2E block**

Run: `npx playwright test tests/e2e/navigation.spec.ts -g "reduced motion"`
Expected: PASS. (Requires the dev/preview server per the existing spec's setup — start it the same way the other e2e tests do.)

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/navigation.spec.ts
git commit -m "test: navigation - reduced-motion visibility guards"
```

---

## Task 5: Blog section — matchMedia gating

**Files:**
- Modify: `src/experience/renderers/HomeRenderer.ts` — `Blog` class (`buildHtml` ~1180-1317, `destroy` ~1319-1329, class fields)

- [ ] **Step 1: Add a matchMedia field to the Blog class**

In the `Blog` class field declarations, add:
```ts
private _mm: gsap.MatchMedia | null = null
```

- [ ] **Step 2: Wrap the reveal timeline in matchMedia**

In `Blog.buildHtml`, wrap the existing initial-state sets + `this._tl = gsap.timeline({ scrollTrigger: {...} })` reveal sequence (the block from the `gsap.set` initial states through `this._trigger = this._tl.scrollTrigger as ScrollTrigger`) inside a no-preference branch, and add a reduce branch. Hover wiring for the send button stays outside `matchMedia` (it is independent of intro motion):
```ts
this._mm = gsap.matchMedia()

this._mm.add("(prefers-reduced-motion: no-preference)", () => {
  // ... the existing initial-state gsap.set calls + this._tl reveal timeline,
  // moved verbatim into this callback ...
  return () => {
    this._headingSplit?.revert()
    this._headingSplit = null
    this._descSplit?.revert()
    this._descSplit = null
  }
})

this._mm.add("(prefers-reduced-motion: reduce)", () => {
  // land everything visible; opacity-only fade on scroll-enter
  const revealEls = [
    ...Array.from(topEls),
    ...Array.from(formItems),
    ...Array.from(linkEls),
    ...Array.from(bottomEls),
  ]
  if (sendEl) revealEls.push(sendEl)
  if (headingEl) revealEls.push(headingEl)
  if (descEl) revealEls.push(descEl)

  gsap.set(revealEls, { autoAlpha: 0, clearProps: "transform" })
  this._trigger = ScrollTrigger.create({
    trigger: section,
    start: "top 80%",
    scroller: Properties.lenis?.options?.wrapper || undefined,
    once: true,
    onEnter: () => gsap.to(revealEls, { autoAlpha: 1, duration: 0.4, stagger: 0.04 }),
  })
})
```
Note: in the reduce branch do not split the heading/description — fade the whole `headingEl`/`descEl` element. Reference the un-split `headingEl` and `descEl` (the elements queried near the top of `buildHtml`); do not call `new SplitText` in this branch.

- [ ] **Step 3: Revert matchMedia in destroy**

In `Blog.destroy`, add as the first line:
```ts
this._mm?.revert()
this._mm = null
```
Keep the existing `_tl?.kill()`, split reverts, and send-button listener cleanup (those cover the hover wiring and any non-mm state).

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i "HomeRenderer.ts" || echo "no HomeRenderer errors"`
Expected: `no HomeRenderer errors`.

- [ ] **Step 5: Manual check + commit**

Manual: load home with OS reduced motion ON — the contact/blog section fades in (opacity only, no slide) on scroll. With reduced motion OFF — the original staggered reveal plays.

```bash
git add src/experience/renderers/HomeRenderer.ts
git commit -m "refactor: blog - matchMedia-gated reveal, opacity fade under reduced motion"
```

---

## Task 6: Services — drop scale transform under reduced motion

**Files:**
- Modify: `src/experience/renderers/HomeRenderer.ts` — `Services.setActiveIndex` (~826-854), `buildHtml` (~883)

Services already zeroes `exitX`/`enterFromX` when `_reducedMotion` is true, and its opacity tweens run correctly once the freeze is gone. The only remaining transform is the exit `scale: 0.8`.

- [ ] **Step 1: Use the helper for the reduced-motion flag**

At `Services.buildHtml`, replace:
```ts
this._reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
```
with:
```ts
this._reducedMotion = prefersReducedMotion()
```
(Add `import { prefersReducedMotion } from "../../utils/motion"` to `HomeRenderer.ts` if not already added in Task 3.)

- [ ] **Step 2: Gate the exit scale**

In `setActiveIndex`, change the exit description tween's `scale` to stay at `1` under reduced motion:
```ts
const exitScale = this._reducedMotion ? 1 : 0.8
// ...
gsap.timeline().to(this._descriptions[prevIdx], {
  opacity: 0,
  x: exitX,
  scale: exitScale,
  duration: Services.DESC_EXIT_DURATION,
  ease: "power2.out",
  overwrite: "auto",
})
```

- [ ] **Step 3: Typecheck + commit**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i "HomeRenderer.ts" || echo "no HomeRenderer errors"`
Expected: `no HomeRenderer errors`.

```bash
git add src/experience/renderers/HomeRenderer.ts
git commit -m "refactor: services - opacity-only description swap under reduced motion"
```

---

## Task 7: CraftSection — matchMedia gating

**Files:**
- Modify: `src/components/CraftSection.ts` — fields (~47-51), `init` (~189-199), `destroy` (~201-222)

CraftSection has three motion behaviors: scrub parallax (`_setupGridAnimation`), scrub opacity fade in/out (`_setupImagesFadeAnimation`), and toggleActions line reveal (`_setupBodySplitAnimation`). Under reduced motion: no parallax, grid stays at full opacity, body lines visible (opacity-only fade on enter).

- [ ] **Step 1: Add a matchMedia field**

In the field declarations add:
```ts
private _mm: gsap.MatchMedia | null = null
```

- [ ] **Step 2: Branch `init` on motion preference**

Replace the body of `init` after `this._collectImages()` / the early return with:
```ts
init() {
  this._textContainer = queryOrNull<HTMLElement>("[data-craft-text]", this._section)
  this._bodyEl = queryOrNull<HTMLElement>("[data-craft-body]", this._section)

  this._collectImages()
  if (this._images.length === 0) return

  this._mm = gsap.matchMedia()

  this._mm.add("(prefers-reduced-motion: no-preference)", () => {
    this._setupGridAnimation()
    this._setupImagesFadeAnimation()
    this._setupBodySplitAnimation()
  })

  this._mm.add("(prefers-reduced-motion: reduce)", () => {
    // no parallax, grid fully visible, body lines fade in once (opacity only)
    const grid = queryOrNull<HTMLElement>("[data-craft-grid]", this._section)
    if (grid) gsap.set(grid, { opacity: 1, clearProps: "transform" })

    if (this._bodyEl) {
      gsap.set(this._bodyEl, { autoAlpha: 0 })
      this._linesTrigger = ScrollTrigger.create({
        trigger: this._section,
        start: "top 80%",
        once: true,
        onEnter: () => gsap.to(this._bodyEl, { autoAlpha: 1, duration: 0.4 }),
      })
    }
    return () => {
      this._bodySplit?.revert()
      this._bodySplit = null
    }
  })
}
```

- [ ] **Step 3: Revert matchMedia in destroy**

In `destroy`, add as the first line:
```ts
this._mm?.revert()
this._mm = null
```
Keep the existing trigger kills, `_bodySplit?.revert()`, and `gsap.killTweensOf(...)` — they remain correct for the no-preference path and clean up any non-mm tweens.

- [ ] **Step 4: Typecheck + commit**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i "CraftSection.ts" || echo "no CraftSection errors"`
Expected: `no CraftSection errors`.

Manual: home with reduced motion ON — craft images sit static (no parallax, no scrub fade), body text fades in once. OFF — parallax + scrub fade + line reveal as before.

```bash
git add src/components/CraftSection.ts
git commit -m "refactor: craft - matchMedia-gated parallax/reveal, static under reduced motion"
```

---

## Task 8: CaseStudyDomManager — matchMedia gating

**Files:**
- Modify: `src/domManagers/CaseStudyDomManager.ts` — fields (~11-12), `init` (~14-165), `transitionIn` (~167-183), `destroy` (~185-190)

- [ ] **Step 1: Add the helper import + matchMedia field**

```ts
import { prefersReducedMotion } from "../utils/motion"
```
Field:
```ts
private _mm: gsap.MatchMedia | null = null
```

- [ ] **Step 2: Wrap the scroll reveals in matchMedia**

Wrap the entire body of `init()` from the `const scroller = ...` line through the `data-learned` loop (everything that sets initial hidden states and creates the `once: true` reveal ScrollTriggers) inside a no-preference branch, and add a reduce branch. Keep `initProgressNav()` outside the branches (it is not motion):
```ts
init(): void {
  this._mm = gsap.matchMedia()

  this._mm.add("(prefers-reduced-motion: no-preference)", () => {
    const scroller = Properties.lenis?.options?.wrapper || undefined
    // ... all existing reveal setup (hero image/title, meta, description split,
    // headings, split-lines, fade-up, perf statement, results count-up,
    // learned items), moved verbatim into this callback ...
    return () => {
      this._splits.forEach((s) => s.revert())
      this._splits = []
    }
  })

  this._mm.add("(prefers-reduced-motion: reduce)", () => {
    const scroller = Properties.lenis?.options?.wrapper || undefined
    // results count-up still happens (it is a number change, not motion); fade
    // every revealed element in on scroll-enter, opacity only, no transforms.
    const revealEls = Array.from(
      this.root.querySelectorAll<HTMLElement>(
        "[data-hero-image],[data-hero-title-inner],[data-hero-title-outer],[data-meta-item],[data-description],[data-heading],[data-split-lines],[data-fade-up],[data-perf-statement],[data-result],[data-learned]"
      )
    )
    revealEls.forEach((el) => {
      gsap.set(el, { autoAlpha: 0, clearProps: "transform,scale" })
      ScrollTrigger.create({
        trigger: el,
        start: "top 90%",
        scroller,
        once: true,
        onEnter: () => {
          gsap.to(el, { autoAlpha: 1, duration: 0.4, ease: "power2.out" })
          const numEl = el.querySelector<HTMLElement>("[data-result-number]")
          if (numEl) {
            const target = parseInt(numEl.textContent || "0")
            gsap.fromTo(
              { val: 0 },
              { val: target, duration: 1.2, ease: "power2.out",
                onUpdate() { numEl.textContent = Math.round(this.targets()[0].val).toString() } }
            )
          }
        },
      })
    })
  })

  initProgressNav()
}
```

- [ ] **Step 3: Add a reduced branch to transitionIn**

At the top of `transitionIn()`, before building `this._tl`, add:
```ts
if (prefersReducedMotion()) {
  const heroImage = this.root.querySelector<HTMLElement>("[data-hero-image]")
  const heroTitleInner = this.root.querySelector<HTMLElement>("[data-hero-title-inner]")
  const heroTitleOuter = this.root.querySelector<HTMLElement>("[data-hero-title-outer]")
  const metaItems = this.root.querySelectorAll("[data-meta-item]")
  gsap.set([heroImage, heroTitleInner, heroTitleOuter].filter(Boolean), {
    clearProps: "transform,scale",
    autoAlpha: 1,
  })
  gsap.set(metaItems, { autoAlpha: 1 })
  return
}
```
Note: the hero image/title/meta are set hidden in the no-preference `init` branch but visible in the reduce `init` branch via the reveal loop; this `transitionIn` reduce branch is a belt-and-braces immediate reveal so the above-the-fold hero is never briefly hidden on entry.

- [ ] **Step 4: Revert matchMedia in destroy**

Replace `destroy` with:
```ts
destroy(): void {
  this._tl?.kill()
  this._mm?.revert()
  this._mm = null
  this._splits.forEach((s) => s.revert())
  this._splits = []
  ScrollTrigger.getAll().forEach((t) => t.kill())
}
```

- [ ] **Step 5: Typecheck + commit**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i "CaseStudyDomManager.ts" || echo "no CaseStudy errors"`
Expected: `no CaseStudy errors`.

Manual: open a case study (`/case-study/atlas`) with reduced motion ON — sections fade in (opacity only) on scroll, result numbers still count up, no slide/scale. OFF — original reveals.

```bash
git add src/domManagers/CaseStudyDomManager.ts
git commit -m "refactor: case-study - matchMedia-gated reveals, opacity fade under reduced motion"
```

---

## Task 9: Consolidate inline matchMedia to the helper + update docs

**Files:**
- Modify: `src/components/Nav.ts`, `src/components/PricingSection.ts`, `src/components/Cursor/Cursor.ts`, `src/components/ButtonLink.ts`, `src/components/WorkSection.ts`, `src/components/Preloader/PreloaderManager.ts`
- Modify: `CLAUDE.md`

These already behave correctly under reduced motion (hover gates / instant-set branches). This task only swaps their inline `window.matchMedia("(prefers-reduced-motion: reduce)").matches` for the shared helper — **no behavior change**. Skip any site that listens to the MediaQueryList `change` event (e.g. `HeroSection.ts` stores the `MediaQueryList` itself for live updates) — those must keep the raw `matchMedia` object.

- [ ] **Step 1: Swap the calls**

In each file above, where you find `window.matchMedia("(prefers-reduced-motion: reduce)").matches` used as a one-off boolean read (not a stored `MediaQueryList`), replace with `prefersReducedMotion()` and add `import { prefersReducedMotion } from "<correct relative path>/utils/motion"`. Leave stored-`MediaQueryList` usages alone.

- [ ] **Step 2: Update CLAUDE.md**

In `CLAUDE.md` under Conventions, replace the GSAP reduced-motion line:
> GSAP: register plugins at module scope, gate animations on `prefers-reduced-motion` (see `webgl.ts` for the canonical pattern), clean up timelines/ScrollTriggers in DOM-manager teardown

with:
> GSAP: register plugins at module scope. Gate motion on reduced-motion via `prefersReducedMotion()` (`src/utils/motion.ts`). For persistent/ScrollTrigger animations use `gsap.matchMedia()` with `(prefers-reduced-motion: no-preference)` / `(prefers-reduced-motion: reduce)` branches and call `mm.revert()` in teardown; for one-shot route transitions branch on `prefersReducedMotion()` and land the final state with a short opacity fade. Clean up timelines/ScrollTriggers/matchMedia in DOM-manager teardown.

- [ ] **Step 3: Typecheck + commit**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -iE "Nav.ts|PricingSection|Cursor.ts|ButtonLink|WorkSection|PreloaderManager" || echo "no component errors"`
Expected: `no component errors`.

```bash
git add src/components CLAUDE.md
git commit -m "refactor: components - use prefersReducedMotion helper; docs - new RM pattern"
```

---

## Task 10: Full verification

**Files:** none (verification only)

- [ ] **Step 1: Unit tests**

Run: `npm run test:run`
Expected: all pass (includes the new `motion.test.ts`).

- [ ] **Step 2: Typecheck the whole project**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no new errors beyond the pre-existing `CaseStudyDomManager` count-up (`fromTo` 2-arg) and `accessibility.test.ts` matcher errors that existed before this work. If your CaseStudy edits touched those `fromTo` calls, confirm they still compile.

- [ ] **Step 3: E2E**

Run: `npm run test:e2e`
Expected: all pass, including the `reduced motion` block.

- [ ] **Step 4: A11y**

Run: the accessibility suite per the repo's setup (`tests/accessibility.test.ts`).
Expected: no new axe violations.

- [ ] **Step 5: Manual sweep (reduced motion ON at OS level)**

Verify each lands visible, fades gently, and never freezes hidden or hangs:
- `/` — hero, work, services, craft, pricing, blog/contact, nav
- `/craft`
- `/case-study/atlas` (and `/forma`)
- a 404 route
Then toggle reduced motion OFF and confirm full motion still plays.

- [ ] **Step 6: Confirm the freeze is gone**

Run: `grep -rn "timeScale(0)" src/ && echo "FOUND (should be removed)" || echo "freeze removed"`
Expected: `freeze removed`.

---

## Self-Review Notes

- **Spec coverage:** helper (Task 1), freeze removal (Task 2), nav WAAPI→GSAP (Task 2), hero WAAPI→GSAP + one-shots (Task 3), E2E guards (Task 4), Blog gating (Task 5), Services (Task 6), CraftSection (Task 7), CaseStudy (Task 8), consolidation + CLAUDE.md (Task 9), verification (Task 10). Archives/TechStack/About/Footer excluded (dead code, confirmed commented out). CraftDomManager excluded (opacity-only, self-corrects). Pricing/Preloader/Hero-stack/Work already correct (consolidated in Task 9 only).
- **Type consistency:** `_mm: gsap.MatchMedia | null` and `this._mm?.revert()` used identically across Blog, CraftSection, CaseStudyDomManager. `prefersReducedMotion()` signature `(): boolean` used everywhere.
- **Intermediate state:** documented in the Ordering note — Tasks 2-4 leave scroll/scrub sections playing full motion under reduced motion until Tasks 5-8 gate them; nothing is hidden or hung in between.
