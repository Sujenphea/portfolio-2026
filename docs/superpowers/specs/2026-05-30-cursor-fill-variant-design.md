# Cursor Fill Variant — Design

**Date:** 2026-05-30
**Status:** Approved (design phase)
**Scope:** A new `fill` cursor variant that snaps the cursor onto a hovered border-pill button, expands to match the button's exact dimensions, and inverts on-button text via mix-blend-mode. Builds on the existing morphing cursor (`src/components/Cursor/`).

## Goal

When the pointer crosses an element tagged `data-cursor="fill"`:

- The cursor's shape tweens from its current size to the element's measured bounding box (width, height, border-radius).
- The cursor's position tweens from the pointer's current location to the element's center, then locks there.
- `mix-blend-mode: difference` activates on the cursor root so the element's existing text remains readable against the new background.
- On exit, the cursor unlocks, the blend mode turns off, and the shape returns to the 8px dot at the pointer's current position.

## Non-goals (v1)

- Re-aligning the cursor when the underlying button moves during a hover (window resize, scroll, layout shifts).
- Magnetic pull / parallax while filled (we pick "snap and lock" — no movement inside the button).
- Per-button color customization (every fill button uses the global `--color-contentColor` / `--color-bgColor` palette via the blend mode).
- Tagging non-pill elements (e.g. card-shaped CTAs) — the design assumes pill geometry but the implementation reads the actual `border-radius` so a square-ish button would also work; just not validated in v1.

## Architecture

### Why this variant is special

Existing variants (`arrow`, `view`, `default`) have static dimensions baked into `cursor-variants.ts`. `fill` cannot — every button has different width because of different text content. The variant must measure the hovered element at runtime.

The behavioral asymmetry stays contained to one branch inside `applyVariant`. The public API (`morph(variant)` / `data-cursor="fill"` / `getCursor()` accessor) stays uniform.

### File changes

| File                                                  | Change                                                                                                                                                          |
|-------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `src/components/Cursor/cursor-variants.ts`            | Add `"fill"` to the `CursorVariant` union. Add a `VARIANTS.fill` entry with sentinel `0` dims (resolved at runtime), the global colors, and empty `labelHtml`. |
| `src/components/Cursor/Cursor.ts`                     | Add `pendingFillTarget`, `fillLocked` fields. Branch on `variant === "fill"` inside `applyVariant`. Skip `pointermove` writes while `fillLocked`. Toggle a `cursor-blend-difference` class on the root. |
| `src/styles/global.css`                               | Add a `.cursor-blend-difference { isolation: isolate; }` rule on the carrier and `mix-blend-mode: difference` on the shape inside it.                          |
| `src/components/WorkSection.astro`                    | Swap `data-cursor="view"` to `data-cursor="fill"` on the "View All Work" button.                                                                                |
| `src/components/PricingSection.astro`                 | Add `data-cursor="fill"` to all three pricing buttons.                                                                                                          |
| `src/components/FooterSection.astro`                  | Add `data-cursor="fill"` to both footer buttons.                                                                                                                |
| `src/components/Navbar.astro`                         | Add `data-cursor="fill"` to both navbar buttons.                                                                                                                |
| `tests/unit/cursor.test.ts`                           | Add a "fill variant" describe block with measurement, lock, unlock, blend-class, dedupe tests.                                                                  |
| `tests/e2e/navigation.spec.ts`                        | Add an E2E test that hovers the "View All Work" button and asserts shape bbox matches button bbox within 0.5px on dims and 1px on center.                       |

### Why mix-blend-mode is scoped, not global

The user picked mix-blend-mode for the text-inversion effect. Applying it to all variants would tint the existing `default` / `arrow` / `view` cursors (cream-on-dark would become mid-grey-on-dark). Scoping it to `fill` via a toggleable class on `[data-cursor-root]` keeps prior variants unchanged.

The class lives on the carrier (root), and the CSS sets `isolation: isolate` on the root + `mix-blend-mode: difference` on the shape. This is the canonical recipe that prevents `will-change: transform` on the carrier from breaking the blend.

## Data flow

### Entry — pointer crosses into `[data-cursor="fill"]`

1. `boundPointerOver` resolves the matched element via `closest("[data-cursor]")` (existing behavior).
2. New branch: if `target.dataset.cursor === "fill"`, set `this.pendingFillTarget = target` before calling `this.requestVariant("fill")`.
3. `requestVariant` debounces 40ms (existing behavior — no special-casing for `fill`).
4. On flush, `applyVariant("fill")` runs.
5. `applyVariant("fill")` body:
   - Reads `this.pendingFillTarget`. If `null`, fall back to the default-variant behavior (defensive — `pendingFillTarget` should always be set when entering via the declarative path, but a future imperative call to `morph("fill")` without prior staging needs a clean fallback).
   - Measures the target via `getBoundingClientRect()` and `getComputedStyle(target).borderRadius` (parsed to `parseFloat`).
   - Computes `centerX = rect.left + rect.width / 2`, `centerY = rect.top + rect.height / 2`.
   - Sets `this.fillLocked = true`.
   - Adds the `cursor-blend-difference` class to `this.root`.
   - Pushes the carrier to the center via `this.xTo(centerX); this.yTo(centerY)` — these are the existing `quickTo` functions; their 0.25s ease handles the position transition.
   - Tweens the shape with `gsap.to(this.shape, { width: rect.width, height: rect.height, borderRadius: parsedRadius, paddingLeft: 0, paddingRight: 0, backgroundColor: ..., color: ..., duration: 0.35, ease: "power3.out" })`.
   - Updates `this.currentVariant = "fill"` and `this.label.innerHTML = ""` (consistent with other variants).

### Exit — pointer crosses out of `[data-cursor="fill"]`

1. `boundPointerOut` runs through the existing adjacency check (`relatedTarget` inside another `[data-cursor]` element → skip). This already handles the "moving from one fill button to an adjacent data-cursor element" case.
2. `requestVariant("default")` is called (after the 40ms debounce).
3. On flush, `applyVariant("default")` runs.
4. New branch at the top of `applyVariant`: if `this.currentVariant === "fill"` and `variant !== "fill"`, treat this as a fill-exit:
   - Set `this.fillLocked = false` immediately.
   - Push the carrier to the last known pointer coords: `this.xTo(this.lastPointer.x); this.yTo(this.lastPointer.y)`.
   - Remove the `cursor-blend-difference` class from `this.root`.
   - Clear `this.pendingFillTarget = null`.
5. Continue with the normal variant application — tween shape to the new variant's dimensions.

### Pointer movement while filled

`boundPointerMove` gets one additional guard at the top:

```ts
if (this.fillLocked) return
```

The handler still receives events (so `lastPointer` stays accurate for re-entry into other variants), but the GSAP carrier writes are skipped. The carrier holds its locked position from entry.

Adjust: `lastPointer` should still update so the unlock path has a current pointer position to ease back to. Re-order:

```ts
private boundPointerMove = (e: PointerEvent) => {
  this.lastPointer.x = e.clientX
  this.lastPointer.y = e.clientY
  if (this.fillLocked) return
  this.xTo(e.clientX)
  this.yTo(e.clientY)
}
```

### Tween-kill compatibility

The existing dedupe (`if (this.currentVariant === variant) return`) at the top of `applyVariant` continues to gate re-entry into the same variant. For `fill`, this means rapidly leaving and re-entering the same button within the 40ms debounce window is a no-op (variant stays `fill`, target lock holds). The `pendingFillTarget` field is updated by `boundPointerOver` before each call to `requestVariant`, so re-entering a *different* fill button correctly re-measures.

Edge case: re-entering the same fill button (where dedupe early-returns) but the button has changed size since (e.g. resize). Out of scope for v1.

## CSS

Append to `src/styles/global.css` (no `@theme` change required):

```css
[data-cursor-root].cursor-blend-difference {
  isolation: isolate;
}

[data-cursor-root].cursor-blend-difference [data-cursor-shape] {
  mix-blend-mode: difference;
}
```

`isolation: isolate` on the carrier creates a new stacking context that confines the blend operation to the cursor element. Without it, `mix-blend-mode` can fail silently when the carrier has `will-change: transform` (the existing Tailwind class on the cursor root). The shape — the child element — is the one that actually blends.

## Variant registry

Append to `VARIANTS` in `src/components/Cursor/cursor-variants.ts`:

```ts
fill: {
  width: 0,         // resolved at runtime from the hovered element
  height: 0,        // resolved at runtime
  paddingInline: 0,
  borderRadius: 0,  // resolved at runtime
  background: "var(--color-contentColor)",
  color: "var(--color-bgColor)",
  labelHtml: "",
},
```

And extend the union:

```ts
export type CursorVariant = "default" | "arrow" | "view" | "fill"
```

`Record<CursorVariant, CursorVariantConfig>` keeps TypeScript's exhaustiveness check honest — the manager's `applyVariant` switch has to handle the new key.

The sentinel zeros are inert: the `fill` branch in `applyVariant` substitutes the measured values before tweening. They exist purely to satisfy the uniform record shape.

## Buttons tagged in v1

| File                                    | Line | Button                                           | Action                                         |
|-----------------------------------------|------|--------------------------------------------------|------------------------------------------------|
| `src/components/WorkSection.astro`      | 63   | "View All Work (10)"                             | Change `data-cursor="view"` → `data-cursor="fill"` |
| `src/components/PricingSection.astro`   | 69   | Pricing tier 1 CTA                               | Add `data-cursor="fill"`                       |
| `src/components/PricingSection.astro`   | 99   | Pricing tier 2 CTA                               | Add `data-cursor="fill"`                       |
| `src/components/PricingSection.astro`   | 128  | Pricing tier 3 CTA                               | Add `data-cursor="fill"`                       |
| `src/components/FooterSection.astro`    | 59   | Footer button 1                                  | Add `data-cursor="fill"`                       |
| `src/components/FooterSection.astro`    | 69   | Footer button 2                                  | Add `data-cursor="fill"`                       |
| `src/components/Navbar.astro`           | 60   | Navbar button 1                                  | Add `data-cursor="fill"`                       |
| `src/components/Navbar.astro`           | 77   | Navbar button 2                                  | Add `data-cursor="fill"`                       |

The work row divs (which carry `data-cursor="view"`) are intentionally not touched — rows are not buttons. The Preloader pill (`Preloader.astro:62`) is skipped — the preloader hides before the cursor mounts.

## Testing

### Unit (`tests/unit/cursor.test.ts`)

New "fill variant" describe block with fake timers (same setup as the existing "declarative data-cursor" block):

- **`applyVariant("fill")` reads getBoundingClientRect from the staged target and writes those dims onto the shape's GSAP tween.** Stub the button with `Element.prototype.getBoundingClientRect` returning a known rect (e.g. `{ left: 100, top: 200, width: 240, height: 56, right: 340, bottom: 256, x: 100, y: 200, toJSON: () => ({}) }`). After `dispatchEvent` + `advanceTimersByTime(45)`, assert the shape's GSAP tween targets match the measured width/height.
- **`fillLocked` blocks pointermove writes.** Trigger `fill`. Dispatch `pointermove` with `(123, 456)`. Read the `xTo` target value (introspect via GSAP's `gsap.getProperty(root, "x")` after flushing the global timeline). It should equal the button center, not `123`. The `lastPointer` field should still be updated to `(123, 456)`.
- **Exit unlocks and snaps the carrier to `lastPointer`.** After `fill` entry, dispatch a `pointermove` to `(50, 60)` (lastPointer updates while ignored visually), then trigger exit via `pointerout`. After flushing, assert `fillLocked === false` and the carrier's `xTo` target equals `50` (it eases there from the lock position).
- **The blend class is added on entry and removed on exit.** Assert `root.classList.contains("cursor-blend-difference")` toggles correctly.
- **Dedupe holds.** Two consecutive `pointerover` events on the same fill button leave the shape tween reference unchanged (existing dedupe behavior; no special-case for fill).
- **Imperative `morph("fill")` without a staged target falls back to default.** Call `getCursor()!.morph("fill")` directly. Assert `currentVariant === "default"` (the fallback) — defensive guard.

### E2E (`tests/e2e/navigation.spec.ts`)

Add to the existing `test.describe("morphing cursor", ...)` block:

```ts
test("fills border-pill button and inverts via blend mode", async ({ page }) => {
  await page.goto("/")
  await page.waitForLoadState("networkidle")

  const root = page.locator("[data-cursor-root]")
  const shape = page.locator("[data-cursor-shape]")
  const button = page.locator('[data-cursor="fill"]').first()

  await button.scrollIntoViewIfNeeded()
  await button.hover()

  await expect(root).toHaveClass(/cursor-blend-difference/)

  await expect.poll(async () => {
    const a = await shape.boundingBox()
    const b = await button.boundingBox()
    if (!a || !b) return Number.POSITIVE_INFINITY
    return Math.max(
      Math.abs(a.width - b.width),
      Math.abs(a.height - b.height),
      Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)),
      Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)),
    )
  }, { timeout: 2000 }).toBeLessThan(1.5)

  await page.mouse.move(0, 0)

  await expect(root).not.toHaveClass(/cursor-blend-difference/)
  await expect
    .poll(async () => (await shape.boundingBox())?.width ?? 0)
    .toBeLessThanOrEqual(12)
})
```

The `1.5` tolerance covers the 0.35s shape-tween + 0.25s carrier-tween fully settled, allowing for sub-pixel rounding by the browser.

### A11y

The existing accessibility tests (`aria-hidden`, axe-clean) continue to apply unchanged — the blend mode is a visual property, the cursor stays decorative.

## Risks & open considerations

- **Mix-blend-mode + WebGL canvas.** The canvas underneath the cursor renders via Three.js to a `<canvas>` element. Blend mode applies to the cursor against everything beneath it in the same stacking context. The `isolation: isolate` on the cursor root scopes the blend to *the cursor itself*, so the WebGL canvas is not blended into. Worth smoke-testing on the home page (which has the heaviest WebGL scene) to confirm there is no visible interaction with the noise grain or canvas.
- **Subpixel jitter.** GSAP's quickTo interpolates to fractional pixels. The 1.5px tolerance in the E2E test absorbs this; visually the shape is still perfectly aligned.
- **Pointer-events on the button.** The cursor has `pointer-events: none` (already set on the root). The blend mode does not change this — the button's own click handlers still fire normally.
- **Reduced-motion users.** Cursor is gated off entirely for `prefers-reduced-motion: reduce` (existing behavior). No special handling needed for the fill variant.
- **Imperative `morph("fill")` from a future caller.** Without a staged `pendingFillTarget`, the variant falls back to `default` (covered by the unit test above). If a future caller wants imperative fill, the API can be extended to accept a target element argument — out of scope here.
