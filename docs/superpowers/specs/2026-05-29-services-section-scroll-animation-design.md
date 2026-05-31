# Services Section Scroll Animation

## Goal

As the user scrolls past the Services section, animate the four service titles (Frontend, Motion, 3D, Migration) and swap the sticky description so that the title closest to the viewport's vertical center reads as "active." The animation must stay buttery smooth on scroll.

## Behavior

### Title opacity and x-translate

Each title is driven by its distance from the viewport's vertical center.

- `distance = clamp(|titleCenterY - viewportCenterY| / falloff, 0, 1)`
- `weight = smoothstep(1 - distance)` so the curve is smooth at both ends and peaks crisply at center.
- `opacity = lerp(0.2, 1.0, weight)`
- `translateX = lerp(0, 12px, weight)` (right nudge as the title approaches center, returns as it leaves).

`falloff` is set to roughly half the vertical stride between adjacent titles, so a title is fully "active" only when it is closer to center than either neighbor. Tunable constant in the renderer.

### Active index and description cross-fade

- `activeIndex = argmin(distance)` across the four titles.
- At the edges, the index clamps naturally because Frontend remains the nearest before the section enters center, and Migration remains the nearest after it has passed.
- The four descriptions are stacked absolutely in the existing sticky container. Each has a CSS `transition: opacity 300ms ease` and starts at `opacity: 0`. The renderer sets `opacity: 1` on the active description and `0` on the others. The renderer only writes when `activeIndex` changes, not every frame.

### Edges

Clamp to nearest. No fade-out at the section's top or bottom. The first and last titles remain active outside their normal range.

## Architecture

### Where the logic lives

Inside `src/experience/renderers/HomeRenderer.ts`, mirroring the pattern used for the About section. The renderer already runs in the shared Lenis-tied rAF loop and has access to `Properties.lenis.scroll` and `Properties.viewportHeight`, so the services animation reuses the same smoothed scroll value with no extra listener or rAF.

The renderer's setup phase:

1. Resolve the section element via `[data-services-section]`.
2. Query `[data-services-title]` and `[data-services-description]` lists.
3. Cache each title's `offsetTop + height / 2` relative to a stable reference (the document or the section's offset top). Recompute on resize and on font load.
4. Track `lastActiveIndex` to skip redundant DOM writes.

The renderer's per-frame phase:

1. Compute `viewportCenterY = Properties.lenis.scroll + Properties.viewportHeight / 2`.
2. For each title, compute `distance`, `weight`, opacity, and translateX. Write `el.style.opacity` and `el.style.transform = translate3d(Xpx, 0, 0)`.
3. Find the smallest distance, derive `activeIndex`.
4. If `activeIndex !== lastActiveIndex`, write `opacity: 1` on the new active description and `opacity: 0` on the others (or toggle a class). Update `lastActiveIndex`.

No `getBoundingClientRect` in the hot path. Only opacity and transform writes, no reads after writes.

### DOM changes in `src/components/ServicesSection.astro`

- Add `data-services-section` on the outer `<section>`.
- Add `data-services-title` and `data-index="{i}"` on each title `<div>` in the titles loop.
- Add `data-services-description` and `data-index="{i}"` on each absolute description `<div>` in the descriptions loop.
- Remove the hard-coded `opacity-20` / `opacity-100` classes from titles. The renderer drives opacity.
- Set base `opacity: 0` and `transition: opacity 300ms ease` on the description elements (via inline style or a single shared class).
- The titles need `will-change: transform, opacity` to keep the GPU layer warm during the section.

### Lifecycle

- Setup on `HomeRenderer` activation (alongside the existing about-section setup).
- Resize handler recomputes cached offsets.
- Teardown clears inline styles on titles and descriptions and nulls cached arrays, matching the existing teardown pattern in the renderer.

## Smoothness guarantees

- Single shared rAF (Lenis-driven), no per-section scroll listeners.
- Position math uses cached offsets, no per-frame layout reads.
- Per-frame writes restricted to `opacity` and `transform: translate3d(...)`. Both are compositor-only.
- Description swap uses CSS transition triggered only on index change, so the hot loop never tweens four overlapping opacities.
- All four titles share the same write pattern, no branches inside the inner loop.

## Non-goals

- No scroll-snap.
- No mobile animation (the description is hidden under `lg`). On mobile, titles stay at full opacity, no transform; the renderer skips setup when the description container is not displayed.
- No prefers-reduced-motion handling beyond skipping the transform (opacity gradient is acceptable for reduced motion; transform is omitted when `prefers-reduced-motion: reduce`).

## Tunables

Defined as constants near the renderer setup:

- `INACTIVE_OPACITY = 0.2`
- `ACTIVE_OPACITY = 1.0`
- `MAX_TRANSLATE_X = 12` (px)
- `FALLOFF_FACTOR = 0.5` (multiplier applied to the average inter-title stride)
- `DESCRIPTION_FADE_MS = 300`

## Files touched

- `src/components/ServicesSection.astro` (data attributes, base styles, remove static opacity classes)
- `src/experience/renderers/HomeRenderer.ts` (setup, per-frame update, resize, teardown)
