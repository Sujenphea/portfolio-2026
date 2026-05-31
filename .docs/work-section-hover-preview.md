# WorkSection hover-driven floating preview

## Goal
When hovering a work row on desktop, scale-in a floating image preview centered on the cursor. While moving between rows, animate the inner image-stack to the active row. When the cursor leaves the work section, scale-out.

## Locked decisions
- **Position**: cursor-follow, centered on cursor.
- **Exit trigger**: `pointerleave` on `<section id="work">`.
- **Data**: `WORKS.map(...)` drives both rows AND the image tile stack. Same index = same item, so `activeIndex` works for both.
- **Animation lib**: GSAP 3.13 (already installed). `quickTo` for cursor follow, `gsap.to` with `overwrite: true` for scale and track translation.
- **Scale feel**: scale 0 -> 1 + opacity 0 -> 1, ~0.4s, `power2.out` in / `power2.in` out.
- **Enter sync**: track translation set instantly (`gsap.set`) before scale-in fires. No wrong-image flash.

## DOM restructure (3-layer transform split)

Single-element approach guarantees GSAP tween conflicts (position vs scale on same transform). Split into three concentric elements so each tween owns its own transform.

```
[fixed pointer-events-none]                <- position layer (follows cursor)
  [aspect-3/2 w-25vw -translate-1/2]       <- scale + opacity layer
    [overflow-hidden bg-#eee]              <- static mask
      [w-full]                             <- track (translates Y for active index)
        WORKS.map(w => <tile>)             <- image tiles
```

| Layer | Owns | GSAP API |
|---|---|---|
| Position layer | `x`, `y` (cursor follow) | `gsap.quickTo` |
| Scale layer | `scale`, `opacity` | `gsap.to(..., { overwrite: true })` |
| Track | `y` (`-i * 100%`) | `gsap.to` / `gsap.set` |

`-translate-x-1/2 -translate-y-1/2` on the scale layer handles "centered on cursor" without polluting GSAP's transform.

## Data wiring

1. Rows: replace `Array(4).fill(0).map((_, i) => ...)` with `WORKS.map((work, i) => ...)`. Wire `work.name` -> title, `work.categories` -> pills. Tag each row with `data-work-row-index={i}`.
2. Image tiles: replace 4 hardcoded `<img>` with `WORKS.map((work) => <tile src={work.url}>)`. Renders 2 rows + 2 tiles today; adding to `WORKS` later wires both automatically.

## State machine

```ts
let visible = false
let activeIndex = -1
```

## Event handlers

| Event | Handler |
|---|---|
| `pointermove` on `<section>` | `xTo(e.clientX); yTo(e.clientY)` |
| `pointerenter` on row `i` | If `!visible`: snap position + track instantly, then scale-in. Else: animate track to `-i*100%`. Update state. |
| `pointerleave` on `<section>` | Scale-out, set `visible = false`. |

On first show, snap position (`gsap.set`) before scale-in to prevent a visible "fly-in from old position" glitch.

## Smoothness guarantees

1. `quickTo` not direct transform writes. Smooth at any framerate.
2. `overwrite: true` on every re-triggerable tween (scale, track Y). Prevents queue judder.
3. Transform + opacity only. No layout-triggering properties.
4. `will-change: transform` on position, scale, track layers. GPU layer up front.
5. Feature-gate on `(hover: hover) and (min-width: 1024px)`. No mobile cost.
6. No DOM reads inside `pointermove`. Cache dimensions if needed.

## Cleanup

- Astro client `<script>` block, idempotent (guard with `data-init` flag).
- Listen for `astro:before-swap` to kill tweens and remove listeners.

## Files touched
- `src/components/WorkSection.astro` only. No new files.

## Tuned defaults

- Scale in: 0.4s `power2.out`
- Scale out: 0.35s `power2.in`
- Track translate: 0.5s `power2.inOut`
- Cursor lerp: 0.3s via `quickTo`

## Verification

- `pnpm dev`, open homepage, hover-test on desktop viewport (>=1024px).
- Golden path: cursor enters first row -> scales in centered on cursor at correct image. Move to second row -> image slides up smoothly. Move to gap area inside section -> stays visible. Move outside section -> scales out.
- Stress test: rapid mouse swipes across rows (overwrite handling). Rapid enter/leave at section edge.
- Mobile viewport: no script side effects; inline `lg:hidden` images unchanged.
