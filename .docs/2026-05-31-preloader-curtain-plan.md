# Preloader Curtain Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the preloader's image carousel + small `%` with a solid dark screen, subtle film grain, a large cream `000 → 100` counter, and a staggered rounded-top vertical-strip curtain that lifts up to reveal the site.

**Architecture:** `Preloader.astro` owns markup (grain layer, hero counter, strip-curtain layer, existing timeout/retry). `PreloaderManager.ts` owns imperative logic (smoothed progress → 3-digit counter, staggered-strip exit timeline, preserved loader contract). A new pure `formatProgress()` helper is unit-tested. Two dark/cream theme tokens are added to `global.css`. Reduced-motion is handled by the existing global GSAP/CSS gates — no bespoke code.

**Tech Stack:** Astro 5, TypeScript, Tailwind 4 (`@theme` tokens), GSAP 3, the project's existing grain vocabulary (`/assets/noise.png` + `@keyframes grain`, as used in `baseLayout.astro:101`), Vitest.

**Reference spec:** `.docs/2026-05-31-preloader-curtain-redesign.md`

---

## File Structure

- **Create** `src/components/Preloader/preloaderUtils.ts` — pure helpers (`formatProgress`). Isolated so the formatting logic is unit-testable without DOM.
- **Create** `tests/unit/preloader.test.ts` — unit tests for `formatProgress`.
- **Modify** `src/styles/global.css` — add `--color-preloader-bg` and `--color-preloader-fg` to the `@theme` block.
- **Modify** `src/components/Preloader/Preloader.astro` — remove carousel, add grain layer + hero counter + strip-curtain layer, keep timeout/retry.
- **Modify** `src/components/Preloader/PreloaderManager.ts` — delete carousel logic, use `formatProgress`, replace fade exit with staggered-strip timeline, preserve progress/timeout/contract.

Out of scope: `src/utils/loader.ts`, `AppManager` wiring (the `animatePreloader`/`onLoadAnimationComplete` contract is unchanged), any WebGL renderer.

---

## Task 1: Pure progress formatter (TDD)

**Files:**
- Create: `src/components/Preloader/preloaderUtils.ts`
- Test: `tests/unit/preloader.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/preloader.test.ts
import { describe, expect, it } from "vitest"
import { formatProgress } from "../../src/components/Preloader/preloaderUtils"

describe("formatProgress", () => {
  it("zero-pads to three digits", () => {
    expect(formatProgress(0)).toBe("000")
    expect(formatProgress(7)).toBe("007")
    expect(formatProgress(42)).toBe("042")
  })

  it("rounds to the nearest integer", () => {
    expect(formatProgress(46.4)).toBe("046")
    expect(formatProgress(46.6)).toBe("047")
  })

  it("clamps into the 0-100 range", () => {
    expect(formatProgress(-5)).toBe("000")
    expect(formatProgress(150)).toBe("100")
  })

  it("renders a full 100 without truncation", () => {
    expect(formatProgress(100)).toBe("100")
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/preloader.test.ts`
Expected: FAIL — cannot resolve `formatProgress` / module not found.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/components/Preloader/preloaderUtils.ts

/**
 * Format a 0-100 progress value as a zero-padded 3-digit string ("000"-"100").
 * Clamps out-of-range input and rounds to the nearest integer.
 */
export function formatProgress(value: number): string {
  const clamped = Math.max(0, Math.min(100, value))
  return String(Math.round(clamped)).padStart(3, "0")
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/unit/preloader.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/Preloader/preloaderUtils.ts tests/unit/preloader.test.ts
git commit -m "feat: preloader - 3-digit progress formatter"
```

---

## Task 2: Theme tokens for the dark screen + cream counter

**Files:**
- Modify: `src/styles/global.css` (the `@theme { ... }` block; tokens currently end at `--color-brand-green: #105446;` before `--animate-spin`)

- [ ] **Step 1: Add the two tokens**

In the `@theme` block, immediately after the line `--color-brand-green: #105446;`, add:

```css
  /* preloader */
  --color-preloader-bg: #0a0a0a;
  --color-preloader-fg: #e8e4d8;
```

- [ ] **Step 2: Verify the build resolves the tokens**

Run: `npm run build`
Expected: build completes with no "unknown utility" / CSS errors. (These tokens become `bg-preloader-bg` and `text-preloader-fg` utilities used in Task 3.)

- [ ] **Step 3: Commit**

```bash
git add src/styles/global.css
git commit -m "style: preloader - add dark/cream theme tokens"
```

---

## Task 3: Preloader markup rework

**Files:**
- Modify: `src/components/Preloader/Preloader.astro`

Replace the entire file contents below. This removes the `images` array, the `#loader-image-wrapper` carousel, and the small `#loader-percent`; adds a film-grain layer (reusing the existing `.noise` class), a strip-curtain layer of 6 strips, and a large cream hero counter; keeps the timeout/retry block. The `loader-percent` id is preserved so `PreloaderManager` keeps working.

```astro
---
import { cn } from "../../utils/utils"

export const preloaderContainerId = "loader-container"
export const preloaderLoaderProgressId = "loader-progress"

// number of curtain strips; kept in sync with PreloaderManager's strip query
const stripCount = 6
---

<div id={preloaderContainerId} class={cn("z-[20]", "fixed inset-0", "overflow-hidden")}>
  {/* strip curtain — the dark loading screen, sliced into vertical strips that lift on exit */}
  <div class={cn("absolute inset-0", "flex", "pointer-events-none select-none")}>
    {
      Array.from({ length: stripCount }).map(() => (
        <div data-loader-strip class={cn("h-full flex-1", "bg-preloader-bg")} />
      ))
    }
  </div>

  {/* film grain — subtle animated noise above the strips, below the counter.
      Reuses the project's grain vocabulary (noise.png + @keyframes grain) from baseLayout.astro;
      opacity kept low (subtle) like AboutSection's 0.03. */}
  <div
    class={cn("absolute inset-0", "pointer-events-none select-none", "opacity-[0.04]")}
    style="background:url(/assets/noise.png) repeat;animation:grain .3s steps(1) infinite"
  >
  </div>

  {/* content */}
  <div class={cn("relative h-full w-full", "flex items-center justify-center", "pointer-events-none")}>
    {/* hero counter */}
    <div
      id="loader-percent"
      class={cn(
        "text-preloader-fg font-mono leading-none tracking-tight",
        "tabular-nums",
        "text-[clamp(5rem,18vw,16rem)]"
      )}
    >
      000
    </div>
  </div>

  {/* timeout / retry */}
  <div
    id="loader-message"
    class={cn(
      "absolute inset-x-0 bottom-16",
      "flex flex-col items-center gap-3",
      "text-preloader-fg text-sm md:text-base",
      "pointer-events-none opacity-0 transition-opacity duration-200"
    )}
    aria-live="polite"
  >
    <p id="loader-message-text" class="text-preloader-fg/80 text-center">Loading…</p>
    <button
      id="loader-retry"
      type="button"
      class={cn(
        "pointer-events-auto rounded-full border border-white/30 px-4 py-2",
        "text-preloader-fg/90 bg-white/10",
        "backdrop-blur-sm hover:bg-white/20 focus:ring focus:ring-white/30 focus:outline-none"
      )}
    >
      Retry
    </button>
  </div>
</div>
```

- [ ] **Step 1: Replace the file** with the markup above.

- [ ] **Step 2: Verify it builds and the page renders**

Run: `npm run build`
Expected: build succeeds, no missing-import or unknown-class errors.

Then run: `npm run dev`, open the site. Expected: dark full-screen preloader, large cream `000` centered, subtle grain texture. (Counter will not animate yet — that is Task 4. It may flash and disappear once assets load; that is fine.)

- [ ] **Step 3: Commit**

```bash
git add src/components/Preloader/Preloader.astro
git commit -m "feat: preloader - dark screen, hero counter, strip-curtain markup"
```

---

## Task 4: Manager — hero counter + staggered-strip exit

**Files:**
- Modify: `src/components/Preloader/PreloaderManager.ts`

This rewrites the manager: removes all image-carousel state and methods, queries the curtain strips, formats the counter via `formatProgress`, and replaces the fade-out `hidePreloader` with a staggered rounded-top strip lift. The loader contract (`animatePreloader`, `update` via `RAFCollection`, `onTimeout`, retry, and the final `onLoadAnimationComplete.dispatch()`) is preserved.

- [ ] **Step 1: Replace the file** with:

```ts
import gsap from "gsap"
import { Properties } from "../../utils/properties"
import { RAFCollection } from "../../utils/RAFCollection"
import { formatProgress } from "./preloaderUtils"

export const preloaderContainerId = "loader-container"
export const preloaderLoaderProgressId = "loader-progress"

export class PreloaderManager {
  // html
  preloaderContainerEl: HTMLElement
  preloaderMessageEl: HTMLElement | null
  preloaderMessageTextEl: HTMLElement | null
  preloaderRetryButtonEl: HTMLButtonElement | null

  // counter
  private _percentEl: HTMLElement | null

  // curtain
  private _strips: HTMLElement[]

  // variables
  preloaderHidden = false
  percent = { value: 0, smoothValue: 0 }
  private timeoutActive = false

  /* --------------------------------- animate -------------------------------- */
  animatePreloader(percent: number) {
    this.percent.value = percent
  }

  hidePreloader() {
    RAFCollection.remove(this.update)
    this.hideTimeoutMessage()

    // ensure the final read is a clean "100"
    if (this._percentEl) this._percentEl.textContent = formatProgress(100)

    const tl = gsap.timeline({
      onComplete: () => {
        Properties.loader.onLoadAnimationComplete.dispatch()
      },
    })

    // counter fades out first
    if (this._percentEl) {
      tl.to(this._percentEl, { autoAlpha: 0, duration: 0.4, ease: "power2.out" })
    }

    // strips lift up and off, staggered from centre, rounded leading edge
    if (this._strips.length) {
      tl.to(
        this._strips,
        {
          yPercent: -100,
          borderTopLeftRadius: "50%",
          borderTopRightRadius: "50%",
          duration: 0.9,
          ease: "power3.inOut",
          stagger: { each: 0.08, from: "center" },
        },
        "-=0.15"
      )
    } else {
      // no strips found — fall back to a clean container fade
      tl.to(this.preloaderContainerEl, { autoAlpha: 0, duration: 0.5 }, "-=0.2")
    }
  }

  private showTimeoutMessage(context?: string) {
    this.timeoutActive = true

    if (this.preloaderMessageEl) {
      this.preloaderMessageEl.classList.remove("opacity-0", "pointer-events-none")
      this.preloaderMessageEl.classList.add("opacity-100")
    }

    if (this.preloaderMessageTextEl) {
      const baseText = "Taking longer than expected."
      this.preloaderMessageTextEl.textContent = context ? `${baseText} (${context})` : baseText
    }
  }

  private hideTimeoutMessage() {
    this.timeoutActive = false
    if (this.preloaderMessageEl) {
      this.preloaderMessageEl.classList.add("opacity-0", "pointer-events-none")
      this.preloaderMessageEl.classList.remove("opacity-100")
    }
  }

  private resetProgress() {
    this.preloaderHidden = false
    this.percent = { value: 0, smoothValue: 0 }
    this.preloaderContainerEl.style.opacity = "1"
    this.preloaderContainerEl.style.visibility = "visible"
    if (this._percentEl) this._percentEl.textContent = formatProgress(0)
  }

  private handleTimeout = (payload: { context?: string } = {}) => {
    this.showTimeoutMessage(payload.context)
  }

  private handleRetry = () => {
    if (this.timeoutActive) {
      this.hideTimeoutMessage()
      this.resetProgress()
      Properties.loader.reset()
      Properties.loader.load()
    }
  }

  update() {
    this.percent.smoothValue += (this.percent.value - this.percent.smoothValue) * 0.1

    // update counter text
    if (this._percentEl) {
      this._percentEl.textContent = formatProgress(this.percent.smoothValue)
    }

    // exit
    if (!this.preloaderHidden && this.percent.smoothValue >= 99) {
      this.preloaderHidden = true

      this.hidePreloader()
    }
  }

  /* --------------------------------- public --------------------------------- */
  constructor() {
    this.preloaderContainerEl = document.getElementById(preloaderContainerId) as HTMLElement
    this.preloaderMessageEl = document.getElementById("loader-message")
    this.preloaderMessageTextEl = document.getElementById("loader-message-text")
    this.preloaderRetryButtonEl = document.getElementById("loader-retry") as HTMLButtonElement | null

    this._percentEl = document.getElementById("loader-percent")
    this._strips = Array.from(document.querySelectorAll<HTMLElement>("[data-loader-strip]"))

    if (this._percentEl) this._percentEl.textContent = formatProgress(0)

    this.update = this.update.bind(this)
    RAFCollection.add(this.update)

    Properties.loader.onTimeout.add(this.handleTimeout)
    this.preloaderRetryButtonEl?.addEventListener("click", this.handleRetry)
  }
}
```

- [ ] **Step 2: Verify types and build**

Run: `npm run build`
Expected: build succeeds, no TypeScript errors (no dangling references to removed carousel symbols).

- [ ] **Step 3: Verify behaviour in the browser**

Run: `npm run dev`, open the site.
Expected: counter climbs `000 → 100`; at completion the cream number fades, then the 6 dark strips lift upward with a centre-out stagger and rounded leading edges, revealing the bright site beneath. The site content animates in as before (proves `onLoadAnimationComplete` still fires).

- [ ] **Step 4: Verify reduced-motion fallback**

In the browser devtools, emulate `prefers-reduced-motion: reduce` (Rendering tab) and reload.
Expected: no grain animation, no strip choreography — the preloader resolves near-instantly (global GSAP `timeScale(0)` collapses the timeline) and the site still appears. `onLoadAnimationComplete` still fires.

- [ ] **Step 5: Run the unit suite**

Run: `npm run test:run -- tests/unit/preloader.test.ts`
Expected: PASS (Task 1 tests still green).

- [ ] **Step 6: Commit**

```bash
git add src/components/Preloader/PreloaderManager.ts
git commit -m "feat: preloader - hero counter and staggered-strip curtain exit"
```

---

## Task 5: Cleanup verification

**Files:** none (verification only)

- [ ] **Step 1: Confirm no dead references to the removed carousel**

Run: `grep -rn "loader-image\|data-loader-image\|cycleImage\|_imageWrapper\|loader-percent" src`
Expected: only `loader-percent` matches (in `Preloader.astro` and `PreloaderManager.ts`). No `loader-image`, `data-loader-image`, `cycleImage`, or `_imageWrapper` matches remain.

- [ ] **Step 2: Lint the touched files**

Run: `npx eslint src/components/Preloader/ src/components/Preloader/preloaderUtils.ts`
Expected: no errors.

- [ ] **Step 3: Full build**

Run: `npm run build`
Expected: success.

- [ ] **Step 4: Commit (only if lint/build produced fixes)**

```bash
git add -A
git commit -m "chore: preloader - cleanup after curtain redesign"
```

---

## Self-Review Notes

- **Spec coverage:** dark screen (Task 2 token + Task 3 strips), subtle grain reusing the `noise.png` + `@keyframes grain` vocabulary at `opacity-[0.04]` (Task 3), large contained cream counter via `clamp` (Task 3) fed by `formatProgress` (Task 1, Task 4), staggered rounded-top strip lift (Task 4), timeout/retry preserved (Task 3 + Task 4), contract preserved — `animatePreloader`, `RAFCollection` update, `onLoadAnimationComplete.dispatch()` (Task 4), reduced-motion via existing global gates (Task 4 Step 4). All spec points map to a task.
- **Token naming:** `--color-preloader-bg` / `--color-preloader-fg` produce `bg-preloader-bg` / `text-preloader-fg`, used consistently in `Preloader.astro`.
- **No placeholders:** every code step shows complete content.
- **Decision baked in:** added a dedicated `#e8e4d8` cream token rather than reusing `--color-neutral-300`, per the approved spec. If the user prefers reuse, swap `--color-preloader-fg` references for `text-neutral-300` and drop the token.
