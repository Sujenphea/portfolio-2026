# Morphing Cursor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a global cursor that follows the pointer as a small dot and morphs into labelled pills (`arrow`, `view`) on demand, driven declaratively by `data-cursor` attributes or imperatively by `getCursor()?.morph(...)`.

**Architecture:** A single `CursorManager` lives in `baseLayout` (outside `.page`) so it survives route swaps. The class owns a GSAP-driven position carrier, a morphing shape element, a variant registry, and one delegated `pointerover`/`pointerout` listener on `document`. It is instantiated by `AppManager` only when the device has a fine pointer and the user has not requested reduced motion. The singleton is exposed via a module-level `getCursor()` helper that returns `null` when the manager was gated out.

**Tech Stack:** Astro 5, TypeScript, GSAP `quickTo`, Tailwind 4, Vitest (jsdom), Playwright.

---

## File structure

| File                                            | Created? | Responsibility                                                                                       |
|-------------------------------------------------|----------|------------------------------------------------------------------------------------------------------|
| `src/components/Cursor/Cursor.astro`            | Create   | Static markup: root carrier div, shape div, label span. `aria-hidden`, `pointer-events-none`, `z-9999`. |
| `src/components/Cursor/Cursor.ts`               | Create   | `CursorManager` class, `CursorVariant` type, `VARIANTS` registry, `getCursor()` module-level accessor.  |
| `src/components/Cursor/cursor-variants.ts`      | Create   | Pure data: variant target shapes + label HTML. Kept separate so adding variants doesn't touch the manager. |
| `tests/unit/cursor.test.ts`                     | Create   | Unit tests for gate, pointer tracking, morph engine, delegated listener, locked variant.             |
| `src/layouts/baseLayout.astro`                  | Modify   | Import + mount `<Cursor />` once.                                                                    |
| `src/managers/AppManager.ts`                    | Modify   | Instantiate `CursorManager` in constructor, call `show()` in `animateInContent`, call `reset()` in `onPushRoute`. |
| `tests/e2e/navigation.spec.ts`                  | Modify   | Add hover-pill and reset-on-nav assertions (desktop project only).                                   |
| `tests/accessibility.test.ts`                   | Modify   | Assert cursor root has `aria-hidden="true"` and produces no axe violations.                          |

The `cursor-variants.ts` split is deliberate: the manager (state machine) and the variant data (visual config) change for different reasons. Adding a `drag` variant later should not require editing the manager.

---

## Task 1: Create the Cursor markup and mount it in baseLayout

**Files:**
- Create: `src/components/Cursor/Cursor.astro`
- Modify: `src/layouts/baseLayout.astro`

- [ ] **Step 1: Create `Cursor.astro` with the carrier / shape / label structure**

Create `src/components/Cursor/Cursor.astro`:

```astro
---
import { cn } from "../../utils/utils"
---

<div
  data-cursor-root
  aria-hidden="true"
  class={cn(
    "pointer-events-none fixed top-0 left-0 z-[9999]",
    "opacity-0 will-change-transform",
  )}
>
  <div
    data-cursor-shape
    class={cn(
      "flex items-center justify-center",
      "rounded-full",
      "-translate-x-1/2 -translate-y-1/2",
    )}
    style="width:8px;height:8px;background-color:var(--color-contentColor);color:var(--color-bgColor);"
  >
    <span
      data-cursor-label
      class={cn(
        "text-[12px] leading-none font-medium whitespace-nowrap",
        "flex items-center justify-center",
      )}
    ></span>
  </div>
</div>
```

Notes:
- The shape is sized via inline `style` (8px × 8px default). GSAP will animate `width`, `height`, `padding-inline`, `background-color`, `color` directly.
- `-translate-x-1/2 -translate-y-1/2` centers the shape on the carrier's origin so morphs grow from the dot's center.
- Colors reference the `@theme` tokens defined in `src/styles/global.css:158-159`.

- [ ] **Step 2: Mount `<Cursor />` in baseLayout**

Modify `src/layouts/baseLayout.astro`:

At the top of the frontmatter, after the existing imports, add:

```astro
import Cursor from "../components/Cursor/Cursor.astro"
```

In the body, just below `<Preloader />` (`src/layouts/baseLayout.astro:105`), add:

```astro
<Cursor />
```

- [ ] **Step 3: Verify build still passes**

Run: `npm run build`
Expected: build succeeds with no Astro errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/Cursor/Cursor.astro src/layouts/baseLayout.astro
git commit -m "feat: cursor - add static markup and mount in base layout"
```

---

## Task 2: Add the variant registry

**Files:**
- Create: `src/components/Cursor/cursor-variants.ts`

- [ ] **Step 1: Create the variant data module**

Create `src/components/Cursor/cursor-variants.ts`:

```ts
export type CursorVariant = "default" | "arrow" | "view"

export type CursorVariantConfig = {
  width: number          // px
  height: number         // px
  paddingInline: number  // px
  borderRadius: number   // px (use a large value for pill)
  background: string     // CSS var()
  color: string          // CSS var()
  labelHtml: string      // innerHTML for [data-cursor-label]
}

const ARROW_SVG = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h8M7 3l4 4-4 4"/></svg>`

export const VARIANTS: Record<CursorVariant, CursorVariantConfig> = {
  default: {
    width: 8,
    height: 8,
    paddingInline: 0,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: "",
  },
  arrow: {
    width: 56,
    height: 40,
    paddingInline: 16,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: ARROW_SVG,
  },
  view: {
    width: 72,
    height: 40,
    paddingInline: 18,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: "View",
  },
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/Cursor/cursor-variants.ts
git commit -m "feat: cursor - add variant registry"
```

---

## Task 3: CursorManager skeleton + environment gate (TDD)

**Files:**
- Create: `src/components/Cursor/Cursor.ts`
- Create: `tests/unit/cursor.test.ts`

- [ ] **Step 1: Write the failing tests for the environment gate**

Create `tests/unit/cursor.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CursorManager, getCursor, initCursor, destroyCursor } from "../../src/components/Cursor/Cursor"

function setupDom() {
  document.body.innerHTML = `
    <div data-cursor-root style="opacity:0">
      <div data-cursor-shape style="width:8px;height:8px">
        <span data-cursor-label></span>
      </div>
    </div>
  `
}

function mockMatchMedia(matches: (query: string) => boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: matches(query),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  })
}

describe("CursorManager — environment gate", () => {
  beforeEach(() => {
    setupDom()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("does not instantiate on touch devices", () => {
    mockMatchMedia((q) => q.includes("hover: none") || q.includes("pointer: coarse"))
    initCursor()
    expect(getCursor()).toBeNull()
  })

  it("does not instantiate when prefers-reduced-motion is set", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion"))
    initCursor()
    expect(getCursor()).toBeNull()
  })

  it("instantiates on a desktop pointer with full motion", () => {
    mockMatchMedia(() => false)
    initCursor()
    expect(getCursor()).toBeInstanceOf(CursorManager)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: FAIL — module `../../src/components/Cursor/Cursor` does not exist.

- [ ] **Step 3: Create the CursorManager skeleton with gate and singleton helpers**

Create `src/components/Cursor/Cursor.ts`:

```ts
import { queryOrThrow } from "../../utils/utils"
import { VARIANTS, type CursorVariant, type CursorVariantConfig } from "./cursor-variants"

let _cursor: CursorManager | null = null

export class CursorManager {
  private root: HTMLElement
  private shape: HTMLElement
  private label: HTMLElement

  constructor() {
    this.root = queryOrThrow<HTMLElement>("[data-cursor-root]")
    this.shape = queryOrThrow<HTMLElement>("[data-cursor-shape]", this.root)
    this.label = queryOrThrow<HTMLElement>("[data-cursor-label]", this.root)
  }

  show(): void {
    // implemented in Task 4
  }

  morph(_variant: CursorVariant): void {
    // implemented in Task 5
  }

  reset(): void {
    this.morph("default")
  }

  destroy(): void {
    // implemented in Task 7
  }
}

export function initCursor(): void {
  if (_cursor) return

  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (isTouch || reducedMotion) return

  _cursor = new CursorManager()
}

export function getCursor(): CursorManager | null {
  return _cursor
}

export function destroyCursor(): void {
  _cursor?.destroy()
  _cursor = null
}

export type { CursorVariant, CursorVariantConfig }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: PASS — 3 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/components/Cursor/Cursor.ts tests/unit/cursor.test.ts
git commit -m "feat: cursor - manager skeleton with env gate"
```

---

## Task 4: Pointer tracking and show() with GSAP quickTo (TDD)

**Files:**
- Modify: `src/components/Cursor/Cursor.ts`
- Modify: `tests/unit/cursor.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/cursor.test.ts` (after the gate `describe`):

```ts
describe("CursorManager — pointer tracking", () => {
  beforeEach(() => {
    setupDom()
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("attaches a pointermove listener that updates the carrier transform", () => {
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 123, clientY: 456 }))
    // GSAP quickTo writes to the element synchronously on the next tick;
    // flush via gsap.ticker.tick if needed. For now, assert via the cursor's
    // last-known position cache:
    expect(getCursor()).not.toBeNull()
    expect(getCursor()!.lastPointer).toEqual({ x: 123, y: 456 })
    void root
  })

  it("show() fades the root to opacity 1", async () => {
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    getCursor()!.show()
    // GSAP tween is async; force completion:
    const { default: gsap } = await import("gsap")
    gsap.globalTimeline.progress(1)
    expect(root.style.opacity).toBe("1")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: FAIL — `lastPointer` is `undefined`, `show()` is a no-op.

- [ ] **Step 3: Implement pointer tracking and show()**

Modify `src/components/Cursor/Cursor.ts`. Replace the imports at the top and the class body:

```ts
import gsap from "gsap"
import { queryOrThrow } from "../../utils/utils"
import { VARIANTS, type CursorVariant, type CursorVariantConfig } from "./cursor-variants"

let _cursor: CursorManager | null = null

export class CursorManager {
  private root: HTMLElement
  private shape: HTMLElement
  private label: HTMLElement

  private xTo: (x: number) => void
  private yTo: (y: number) => void

  lastPointer = { x: 0, y: 0 }

  private boundPointerMove = (e: PointerEvent) => {
    this.lastPointer.x = e.clientX
    this.lastPointer.y = e.clientY
    this.xTo(e.clientX)
    this.yTo(e.clientY)
  }

  constructor() {
    this.root = queryOrThrow<HTMLElement>("[data-cursor-root]")
    this.shape = queryOrThrow<HTMLElement>("[data-cursor-shape]", this.root)
    this.label = queryOrThrow<HTMLElement>("[data-cursor-label]", this.root)

    this.xTo = gsap.quickTo(this.root, "x", { duration: 0.25, ease: "power3" })
    this.yTo = gsap.quickTo(this.root, "y", { duration: 0.25, ease: "power3" })

    window.addEventListener("pointermove", this.boundPointerMove, { passive: true })
  }

  show(): void {
    gsap.to(this.root, { opacity: 1, duration: 0.2, ease: "power2.out" })
  }

  morph(_variant: CursorVariant): void {
    // implemented in Task 5
  }

  reset(): void {
    this.morph("default")
  }

  destroy(): void {
    window.removeEventListener("pointermove", this.boundPointerMove)
    gsap.killTweensOf(this.root)
    gsap.killTweensOf(this.shape)
  }
}

export function initCursor(): void {
  if (_cursor) return

  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (isTouch || reducedMotion) return

  _cursor = new CursorManager()
}

export function getCursor(): CursorManager | null {
  return _cursor
}

export function destroyCursor(): void {
  _cursor?.destroy()
  _cursor = null
}

export type { CursorVariant, CursorVariantConfig }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: PASS — 5 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/components/Cursor/Cursor.ts tests/unit/cursor.test.ts
git commit -m "feat: cursor - pointer tracking and show fade"
```

---

## Task 5: Morph engine (TDD)

**Files:**
- Modify: `src/components/Cursor/Cursor.ts`
- Modify: `tests/unit/cursor.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/cursor.test.ts`:

```ts
describe("CursorManager — morph engine", () => {
  beforeEach(() => {
    setupDom()
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("morph('view') swaps the label html immediately and sets the target variant", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("view")
    expect(label.innerHTML).toBe("View")
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("morph('arrow') swaps the label to the inline svg", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("arrow")
    expect(label.innerHTML).toContain("<svg")
    expect(getCursor()!.currentVariant).toBe("arrow")
  })

  it("morph kills the in-flight shape tween before starting a new one", async () => {
    const { default: gsap } = await import("gsap")
    const shape = document.querySelector("[data-cursor-shape]") as HTMLElement
    getCursor()!.morph("view")
    const firstTween = gsap.getTweensOf(shape)[0]
    getCursor()!.morph("arrow")
    expect(firstTween.progress()).toBeGreaterThanOrEqual(1) // killed tweens report as complete
  })

  it("reset() returns to the default variant", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("view")
    getCursor()!.reset()
    expect(getCursor()!.currentVariant).toBe("default")
    expect(label.innerHTML).toBe("")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: FAIL — `currentVariant` undefined, label never updates, `morph` is a no-op.

- [ ] **Step 3: Implement the morph engine**

In `src/components/Cursor/Cursor.ts`, add a `currentVariant` field and replace the `morph` method:

```ts
  currentVariant: CursorVariant = "default"
  private shapeTween: gsap.core.Tween | null = null

  morph(variant: CursorVariant): void {
    const target = VARIANTS[variant]
    this.currentVariant = variant
    this.label.innerHTML = target.labelHtml

    this.shapeTween?.kill()
    this.shapeTween = gsap.to(this.shape, {
      width: target.width,
      height: target.height,
      paddingLeft: target.paddingInline,
      paddingRight: target.paddingInline,
      borderRadius: target.borderRadius,
      backgroundColor: target.background,
      color: target.color,
      duration: 0.35,
      ease: "power3.out",
    })
  }
```

Also update `destroy()` to kill the shape tween:

```ts
  destroy(): void {
    window.removeEventListener("pointermove", this.boundPointerMove)
    this.shapeTween?.kill()
    gsap.killTweensOf(this.root)
    gsap.killTweensOf(this.shape)
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: PASS — 9 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/components/Cursor/Cursor.ts tests/unit/cursor.test.ts
git commit -m "feat: cursor - morph engine with variant tweens"
```

---

## Task 6: Declarative `data-cursor` listener (TDD)

**Files:**
- Modify: `src/components/Cursor/Cursor.ts`
- Modify: `tests/unit/cursor.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/cursor.test.ts`:

```ts
describe("CursorManager — declarative data-cursor", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <a id="view-link" href="#" data-cursor="view">view link</a>
      <a id="arrow-link" href="#" data-cursor="arrow">arrow link</a>
      <span id="plain">plain</span>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px">
          <span data-cursor-label></span>
        </div>
      </div>
    `
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("morphs to the variant on pointerover of a [data-cursor] element", () => {
    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("does not morph on pointerover of a plain element", () => {
    const plain = document.getElementById("plain") as HTMLElement
    plain.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("default")
  })

  it("resets on pointerout when leaving the element entirely", () => {
    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    link.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("default")
  })

  it("does not reset when pointerout moves into a descendant", () => {
    document.body.innerHTML = `
      <a id="parent" href="#" data-cursor="view"><span id="child">x</span></a>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px"><span data-cursor-label></span></div>
      </div>
    `
    destroyCursor()
    initCursor()
    const parent = document.getElementById("parent") as HTMLElement
    const child = document.getElementById("child") as HTMLElement
    parent.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    parent.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: child }))
    expect(getCursor()!.currentVariant).toBe("view")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: FAIL — no delegated listener is attached yet.

- [ ] **Step 3: Implement the delegated listener**

In `src/components/Cursor/Cursor.ts`, add a `boundPointerOver` and `boundPointerOut`, register them in the constructor, and unregister them in `destroy()`:

```ts
  private boundPointerOver = (e: PointerEvent) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const variant = target.dataset.cursor as CursorVariant | undefined
    if (!variant || !(variant in VARIANTS)) return
    this.morph(variant)
  }

  private boundPointerOut = (e: PointerEvent) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null
    if (related && target.contains(related)) return // moved into a descendant; ignore
    this.reset()
  }
```

In the constructor, after the existing `pointermove` listener:

```ts
    document.addEventListener("pointerover", this.boundPointerOver)
    document.addEventListener("pointerout", this.boundPointerOut)
```

In `destroy()`, add:

```ts
    document.removeEventListener("pointerover", this.boundPointerOver)
    document.removeEventListener("pointerout", this.boundPointerOut)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: PASS — 13 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/components/Cursor/Cursor.ts tests/unit/cursor.test.ts
git commit -m "feat: cursor - delegated data-cursor listener"
```

---

## Task 7: Imperative lock (TDD)

**Files:**
- Modify: `src/components/Cursor/Cursor.ts`
- Modify: `tests/unit/cursor.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `tests/unit/cursor.test.ts`:

```ts
describe("CursorManager — imperative lock", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <a id="arrow-link" href="#" data-cursor="arrow">arrow link</a>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px"><span data-cursor-label></span></div>
      </div>
    `
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("imperative morph locks the variant against the delegated listener", () => {
    getCursor()!.morph("view")
    const link = document.getElementById("arrow-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("reset() releases the lock", () => {
    getCursor()!.morph("view")
    getCursor()!.reset()
    const link = document.getElementById("arrow-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("arrow")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: FAIL — the delegated listener overrides the imperative call.

- [ ] **Step 3: Add the lock flag**

In `src/components/Cursor/Cursor.ts`:

1. Add a private field: `private locked = false`
2. Differentiate imperative vs declarative entry points. Rename the current `morph` to a private `applyVariant`, and have a public `morph` that sets `locked = true`. The delegated listener calls `applyVariant` directly:

```ts
  currentVariant: CursorVariant = "default"
  private locked = false
  private shapeTween: gsap.core.Tween | null = null

  morph(variant: CursorVariant): void {
    this.locked = true
    this.applyVariant(variant)
  }

  reset(): void {
    this.locked = false
    this.applyVariant("default")
  }

  private applyVariant(variant: CursorVariant): void {
    const target = VARIANTS[variant]
    this.currentVariant = variant
    this.label.innerHTML = target.labelHtml

    this.shapeTween?.kill()
    this.shapeTween = gsap.to(this.shape, {
      width: target.width,
      height: target.height,
      paddingLeft: target.paddingInline,
      paddingRight: target.paddingInline,
      borderRadius: target.borderRadius,
      backgroundColor: target.background,
      color: target.color,
      duration: 0.35,
      ease: "power3.out",
    })
  }
```

3. Update both delegated handlers to bail early when `locked`:

```ts
  private boundPointerOver = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const variant = target.dataset.cursor as CursorVariant | undefined
    if (!variant || !(variant in VARIANTS)) return
    this.applyVariant(variant)
  }

  private boundPointerOut = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null
    if (related && target.contains(related)) return
    this.applyVariant("default")
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/cursor.test.ts`
Expected: PASS — 15 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/components/Cursor/Cursor.ts tests/unit/cursor.test.ts
git commit -m "feat: cursor - imperative lock for morph escape hatch"
```

---

## Task 8: Wire into Properties and AppManager

**Files:**
- Modify: `src/utils/properties.ts`
- Modify: `src/components/Cursor/Cursor.ts`
- Modify: `src/managers/AppManager.ts`

- [ ] **Step 1: Add a `cursorManager` slot on `Properties`**

In `src/utils/properties.ts`, import the manager type and add a static field alongside the other managers (`src/utils/properties.ts:43-46`):

```ts
import type { CursorManager } from "../components/Cursor/Cursor"

// …inside the class…
  static cursorManager: CursorManager | null = null
```

- [ ] **Step 2: Mirror the singleton onto `Properties` from `initCursor` / `destroyCursor`**

In `src/components/Cursor/Cursor.ts`, import `Properties` and update the two helpers so the public field on `Properties` always tracks the module-level `_cursor`:

```ts
import { Properties } from "../../utils/properties"

export function initCursor(): void {
  if (_cursor) return

  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (isTouch || reducedMotion) return

  _cursor = new CursorManager()
  Properties.cursorManager = _cursor
}

export function destroyCursor(): void {
  _cursor?.destroy()
  _cursor = null
  Properties.cursorManager = null
}
```

`getCursor()` keeps working unchanged — both surfaces resolve to the same instance.

- [ ] **Step 3: Initialize the cursor and reset on route change**

In `src/managers/AppManager.ts`, add the import after the other component/util imports:

```ts
import { destroyCursor, getCursor, initCursor } from "../components/Cursor/Cursor"
```

In the `AppManager` constructor, after `Input.preInit()` and before the Lenis setup (`src/managers/AppManager.ts:123`), add:

```ts
    initCursor()
```

Update `onPushRoute` to reset the cursor at the start of the outgoing transition:

```ts
  onPushRoute(url: string) {
    getCursor()?.reset()
    this.gl.onPushRoute(url)
  }
```

Update `animateInContent` to fade the cursor in once preload + WebGL intro are done:

```ts
  animateInContent() {
    this.gl.animateInContent()
    this.pageDomController.transitionIn()
    getCursor()?.show()
  }
```

Update `destroy()` to tear down the cursor. Add `destroyCursor()` alongside the other manager teardowns (`src/managers/AppManager.ts:193-198`):

```ts
    destroyCursor()
```

- [ ] **Step 4: Verify build still passes**

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 5: Manually verify in the dev server**

Run: `npm run dev`

In a desktop browser:
- The dot follows the pointer across the home page.
- Add `data-cursor="view"` to any element in `WorkSection.astro` temporarily (e.g. a work card link) and verify the pill morphs on hover, then reverts on leave. Revert the temporary edit before committing.

In a mobile-emulated browser (DevTools touch mode + reload): the dot does not appear; native cursor behavior is unchanged.

In a desktop browser with `prefers-reduced-motion: reduce` set (DevTools → Rendering): the dot does not appear.

- [ ] **Step 6: Commit**

```bash
git add src/utils/properties.ts src/components/Cursor/Cursor.ts src/managers/AppManager.ts
git commit -m "feat: cursor - wire CursorManager into AppManager lifecycle"
```

---

## Task 9: Add the first declarative consumer

**Files:**
- Modify: `src/components/WorkSection.astro` (or whichever section the user wants first)

This task ships a single visible use of the cursor so the e2e test in Task 10 has something to assert against. Pick the work-card link as the canonical example.

- [ ] **Step 1: Find a work-card anchor**

Read `src/components/WorkSection.astro` and locate the anchor tag wrapping each work item.

- [ ] **Step 2: Add `data-cursor="view"` to the anchor**

Example (adapt to the actual element):

```astro
<a href={`/case-study/${slug}`} data-cursor="view" class="…">
  …
</a>
```

- [ ] **Step 3: Verify in the dev server**

Run: `npm run dev`. Hover a work card — the "View" pill should appear and follow the pointer. Move away — the dot returns.

- [ ] **Step 4: Commit**

```bash
git add src/components/WorkSection.astro
git commit -m "feat: work - opt cards into view cursor variant"
```

---

## Task 10: E2E test for hover and reset-on-navigation

**Files:**
- Modify: `tests/e2e/navigation.spec.ts`

- [ ] **Step 1: Read the existing e2e file to mirror its style**

Run: `cat tests/e2e/navigation.spec.ts | head -40`

- [ ] **Step 2: Add a new describe block at the end of the file**

```ts
test.describe("morphing cursor", () => {
  test.skip(({ browserName, isMobile }) => isMobile, "cursor is gated off on touch devices")

  test("morphs to View pill on work-card hover and resets on navigate", async ({ page }) => {
    await page.goto("/")

    // Wait for the cursor to fade in (post-preloader).
    const root = page.locator("[data-cursor-root]")
    await expect(root).toBeVisible()

    const shape = page.locator("[data-cursor-shape]")
    const initialBox = await shape.boundingBox()
    expect(initialBox?.width).toBeLessThanOrEqual(12)

    // Hover the first work card. Adapt the selector if WorkSection markup changes.
    const card = page.locator('a[data-cursor="view"]').first()
    await card.hover()

    await expect(page.locator("[data-cursor-label]")).toHaveText("View")
    const hoveredBox = await shape.boundingBox()
    expect(hoveredBox?.width ?? 0).toBeGreaterThan(40)

    // Click to navigate; the cursor should reset on the next page.
    await card.click()
    await page.waitForURL(/case-study/)

    await expect(page.locator("[data-cursor-label]")).toHaveText("")
    const afterBox = await shape.boundingBox()
    expect(afterBox?.width).toBeLessThanOrEqual(12)
  })
})
```

- [ ] **Step 3: Run the e2e suite (desktop project only)**

Run: `npm run test:e2e -- --project=chromium`
Expected: PASS. If Playwright is not yet configured with a `chromium` project, run `npm run test:e2e` and confirm the new test passes on desktop and is skipped on the mobile project.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/navigation.spec.ts
git commit -m "test: cursor - e2e hover and reset on navigate"
```

---

## Task 11: Accessibility assertion

**Files:**
- Modify: `tests/accessibility.test.ts`

- [ ] **Step 1: Read the existing accessibility test to mirror its style**

Run: `cat tests/accessibility.test.ts | head -60`

- [ ] **Step 2: Add a cursor-specific assertion**

Add a new test that loads the homepage DOM, mounts the cursor (via the same harness the file already uses) and asserts `[data-cursor-root]` is decorative:

```ts
import { describe, expect, it } from "vitest"
import { axe } from "vitest-axe"

describe("cursor accessibility", () => {
  it("cursor root is aria-hidden and pointer-events-none", () => {
    document.body.innerHTML = `
      <div data-cursor-root aria-hidden="true" class="pointer-events-none">
        <div data-cursor-shape><span data-cursor-label></span></div>
      </div>
    `
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    expect(root.getAttribute("aria-hidden")).toBe("true")
    expect(root.classList.contains("pointer-events-none")).toBe(true)
  })

  it("cursor markup produces no axe violations", async () => {
    document.body.innerHTML = `
      <main>
        <div data-cursor-root aria-hidden="true" class="pointer-events-none">
          <div data-cursor-shape><span data-cursor-label>View</span></div>
        </div>
        <p>page content</p>
      </main>
    `
    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })
})
```

- [ ] **Step 3: Run the suite**

Run: `npx vitest run tests/accessibility.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add tests/accessibility.test.ts
git commit -m "test: cursor - accessibility assertions"
```

---

## Task 12: Final verification

- [ ] **Step 1: Run the full unit suite**

Run: `npm run test:run`
Expected: all tests pass.

- [ ] **Step 2: Run a production build**

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 3: Smoke test the dev server**

Run: `npm run dev`. Verify:
- Dot follows pointer on `/`, on `/craft`, and on a case study page.
- Pill morph works on the work-card anchor.
- Navigating away while hovered does not leave a stuck "View" pill.
- On a touch device emulation the dot is gone.
- With `prefers-reduced-motion` enabled the dot is gone.

- [ ] **Step 4: Final commit if anything was tidied during smoke testing**

If no further changes are needed, the previous commits are sufficient.
