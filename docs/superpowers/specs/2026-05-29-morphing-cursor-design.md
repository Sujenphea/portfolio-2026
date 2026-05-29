# Morphing Cursor — Design

**Date:** 2026-05-29
**Status:** Approved (design phase)
**Scope:** A global custom cursor that follows the pointer as a small dot and can morph into labelled pill variants (`arrow`, `view`) on demand.

## Goal

Add a single persistent cursor visual to the site that:

- Renders as a small filled dot by default, following the pointer with subtle easing.
- Morphs into pre-defined pill variants when the pointer enters elements that opt in via `data-cursor`.
- Exposes an imperative `morph()` / `reset()` API for sections that already track the pointer themselves (e.g. the WorkSection hover preview).
- Survives route transitions without remounting.
- Does not load on touch devices or when the user prefers reduced motion.

## Non-goals (v1)

- A `drag` variant (deferred until a draggable surface exists).
- `mix-blend-mode: difference` color inversion.
- Magnetic snap to button centers.
- A trailing / secondary ring element.
- Per-page or theme-driven palette overrides beyond the existing `@theme` tokens.

## Architecture

### File layout

```
src/components/Cursor/
  Cursor.astro          markup + scoped Tailwind classes
  Cursor.ts             CursorManager: pointer tracking, morph engine, variant registry
```

Follows the project's Astro + companion-`.ts` pattern (cf. `BubbleLink`, `WorkSection`).

### Wiring

- `baseLayout.astro` mounts `<Cursor />` once, immediately above `<Preloader />`. The cursor element lives outside `.page`, so it persists across route swaps performed by `RouteManager`.
- The native OS cursor is **kept visible**. No `cursor: none` on `<body>` or anywhere else.
- `AppManager.init()` instantiates a single `CursorManager`. Stored on the global `properties` singleton (`src/utils/properties.ts`) alongside `gl`, `composer`, etc., and accessed via a `getCursor()` helper exported from `Cursor.ts`.
- `RouteManager` calls `getCursor()?.reset()` at the start of its `out()` phase to clear any locked variant before the outgoing DOM is removed (otherwise a `data-cursor="view"` hover on a link that triggers navigation can leave the cursor stuck on the next page).

### Why a singleton, not a per-page DomManager

The cursor is global (every page should have it) and stateful (its on-screen position must persist across route swaps so it doesn't jump or flicker). Mounting it per-page would cause visible re-init on every nav. A `DomManager` is the wrong tool — it lives inside `.page` and is replaced by `PageDomController` on route change.

## Public API

```ts
type CursorVariant = "default" | "arrow" | "view"

class CursorManager {
  morph(variant: CursorVariant): void
  reset(): void                          // shorthand for morph("default")
  destroy(): void                        // teardown for tests / HMR
}

export function getCursor(): CursorManager | null
```

`getCursor()` returns `null` on touch devices and when `prefers-reduced-motion: reduce` is set, so callers can use the optional-chaining pattern (`getCursor()?.morph("view")`) and no-op safely without try/catch.

### Declarative usage (the 90% case)

Add `data-cursor` to any element:

```html
<a href="/case-study/atlas" data-cursor="view">…</a>
<button data-cursor="arrow">Next</button>
```

A single delegated `pointerover` / `pointerout` listener on `document` resolves the variant via `event.target.closest("[data-cursor]")`:

- `pointerover` → `morph(target.dataset.cursor as CursorVariant)`
- `pointerout` → `reset()`, only when the pointer leaves the entire opted-in element (not when crossing into a descendant — `pointerout` bubbles, so we check that `event.relatedTarget` is not contained in the same `closest()` element)

`closest()` means nested children inherit their ancestor's variant without re-declaring it.

### Imperative usage (escape hatch)

```ts
import { getCursor } from "../components/Cursor/Cursor"

const cursor = getCursor()
cursor?.morph("view")
// …later, when the custom hit region is exited
cursor?.reset()
```

Used in `WorkSection.ts` and anywhere a custom hit region (velocity-based, full-bleed canvas overlay, etc.) doesn't map cleanly to a DOM element with `data-cursor`.

### Conflict rule

Imperative wins. If `morph("view")` is called while a `data-cursor="arrow"` element is under the pointer, the cursor stays `view` until `reset()` is called explicitly. Implemented with a `lockedVariant` flag that suppresses the delegated declarative listener until cleared by `reset()`.

## Visuals & motion

### Markup

```html
<div data-cursor-root aria-hidden="true" class="pointer-events-none fixed top-0 left-0 z-[9999]">
  <div data-cursor-shape class="…">
    <span data-cursor-label></span>
  </div>
</div>
```

- `[data-cursor-root]` is the position carrier — only `transform: translate3d(x, y, 0)` animates here.
- `[data-cursor-shape]` is the morphing pill — width, height, border-radius, background, color animate here.
- `[data-cursor-label]` is the content slot — its text/icon swaps per variant.

### Motion (GSAP)

Position:

```ts
const xTo = gsap.quickTo(root, "x", { duration: 0.25, ease: "power3" })
const yTo = gsap.quickTo(root, "y", { duration: 0.25, ease: "power3" })
window.addEventListener("pointermove", (e) => { xTo(e.clientX); yTo(e.clientY) }, { passive: true })
```

Morph: one GSAP timeline on `[data-cursor-shape]`. Each variant has a target `{ width, height, borderRadius, backgroundColor, color, labelText }`. `morph()`:

1. Kills the in-flight shape tween.
2. Swaps `labelText` immediately (no crossfade in v1).
3. Tweens the remaining properties with `duration: 0.35, ease: "power3.out"`.

### Variant table

| Variant   | Size                  | Shape   | Background    | Label                          |
|-----------|-----------------------|---------|---------------|--------------------------------|
| `default` | 8px × 8px             | circle  | `--color-fg`  | (empty)                        |
| `arrow`   | ~64px × 40px          | pill    | `--color-fg`  | `→` (inline SVG arrow)         |
| `view`    | auto × 40px, padded   | pill    | `--color-fg`  | "View" (site font)             |

Colors pulled from the `@theme` tokens in `src/styles/global.css`. No hardcoded hex values in markup or `.ts`.

### Layering

- `z-index: 9999` (above the WebGL canvas, below the preloader's intro overlay).
- `pointer-events: none` so the cursor never blocks underlying interactions.
- `mix-blend-mode: difference` is **off** in v1.

## Lifecycle

| Phase                                  | Behavior                                                                                                                                                                                                                                                       |
|----------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `AppManager.init()`                    | Gate check (touch / reduced-motion). If passed, instantiate `CursorManager`, query `[data-cursor-root]`, set up GSAP `quickTo`s, attach delegated listeners.                                                                                                    |
| Preloader hidden                       | `CursorManager.show()` fades the root from `opacity: 0` to `1` over 200ms and sets initial position to the last known pointer coords (or screen center if pointer hasn't moved).                                                                                |
| Route transition (`out` → swap → `in`) | `RouteManager` calls `getCursor()?.reset()` at the start of `out()`. The cursor element itself is untouched — the delegated listener picks up new `data-cursor` attributes on the incoming DOM automatically.                                                  |
| Window resize                          | No-op. Fixed positioning, no layout dependency.                                                                                                                                                                                                                  |
| `destroy()`                            | Kill GSAP tweens, remove listeners. Only used by tests / HMR.                                                                                                                                                                                                    |

### Listener tally

- `document` × `pointerover`, `pointerout` (delegated, bubble phase, non-passive)
- `window` × `pointermove` (passive)

No per-element bindings, no `MutationObserver`.

## Environment gates

```ts
const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
if (isTouch || reducedMotion) return  // CursorManager is never instantiated; getCursor() returns null
```

Evaluated once at init. Mid-session changes (rare) are not handled — the user keeps the native cursor for the rest of the session, which matches how reduced-motion is gated elsewhere in `webgl.ts`.

## Testing

### Unit (`tests/unit/cursor.test.ts`)

- Mock `matchMedia`. Assert `CursorManager` is not instantiated when `(hover: none)` or `(prefers-reduced-motion: reduce)` matches; `getCursor()` returns `null`.
- Assert `morph("arrow")` followed by `morph("view")` cancels the in-flight shape tween (verify via GSAP timeline state, not visual output).
- Assert `reset()` clears `lockedVariant` and returns the cursor's target dimensions to the `default` variant values.
- Assert the delegated `pointerover` listener is suppressed while a `lockedVariant` is set.

### E2E (`tests/e2e/navigation.spec.ts`)

- On `/`, move the pointer over a `[data-cursor="view"]` work card. Assert `[data-cursor-shape]`'s bounding box approximates the View pill dimensions within tolerance.
- Navigate `/` → `/case-study/atlas` mid-hover. Assert the cursor is back to the `default` dot on the new page (no stuck "View" pill).
- Skip both in the mobile project.

### A11y (`tests/accessibility.test.ts`)

- Assert `[data-cursor-root]` has `aria-hidden="true"` and `pointer-events: none`.
- Run axe — no new violations introduced.

## Risks & open considerations

- **Stuck variant on navigation away from a hovered element.** Mitigated by `RouteManager` calling `reset()` at the start of `out()`. Verified by an E2E test (above).
- **Pointer lock / fullscreen.** Out of scope; if either is engaged, the native cursor disappears anyway. No mitigation in v1.
- **Label font loading.** The "View" pill uses the site font; if the font hasn't loaded when the first morph fires, the label will FOUT-swap once. Acceptable — this is the same behavior as every other piece of typography on the site.
- **Two pointers (e.g. drawing tablet + trackpad).** `pointermove` fires for whichever moved most recently; the cursor will jump between them. Not worth solving for v1.
