# Mobile nav — state-driven alternative (rejected)

Design considered but not implemented. Captured for future reference.

## The idea

Drop the GSAP timeline for the menu morph + content stagger. Replace it with a single scalar `menuProgress` (0..1) that lerps toward `menuTarget` (0 or 1) in `AppManager`'s RAF loop. Each frame, re-measure button and panel rects via `getBoundingClientRect`, then derive every animated property from `menuProgress`:

- frame: `lerp(btnRect.top, panelRect.top, eased(p))` for every edge + corner radius
- chars: per-char window — each char animates within `[delay + i*stagger, delay + i*stagger + dur]` of the unit progress range
- socials: same pattern with different timing

Click handlers just flip `menuTarget`. The lerp redirects from current `menuProgress` toward the new target.

## Why it was attractive

- **Smooth spam**: no kill/rebuild — the lerp just redirects from current state. Visually the smoothest possible.
- **Resize during morph**: rects re-read per frame, so the frame tracks the viewport in real time as the user drags.
- **Single source of truth**: one progress value drives everything; no timeline cache to invalidate.
- **No "from" value caching issue** ever — current state is read fresh each frame.

## Why it was rejected (in favour of fresh directional tweens)

- **Custom easing math** to replicate what GSAP eases give for free (`power3.inOut` becomes hand-rolled `easeInOutCubic`).
- **Per-frame `gsap.set` on 30+ chars + 4 socials + frame** during the ~0.6s transition. Higher per-frame cost than a single tween-managed stagger.
- **Hand-rolled stagger windows** (per-char offset + duration normalisation against unit progress) reimplements GSAP's `stagger` option.
- **Cognitive tax** on the next person reading the code — "why is there a custom lerp loop here when everything else in the codebase uses GSAP timelines?"
- **Idle RAF cost** — even with an epsilon-gated early return, the closure is called every frame forever.

The two actual problems we needed to solve were:
1. Resize-while-open → close: cached timeline goes stale.
2. Spam: subtle snap on direction flip with paused-reversible timeline.

The simpler **fresh-directional-tweens** approach (one forward-only tween per click, killing the previous) handles both with ~40 lines instead of ~100, and keeps the codebase idiomatic.

## When this approach *would* be the right choice

- If live rect-tracking during the morph mattered (rare interaction: user drags window border while menu is mid-transition and expects pixel-perfect tracking).
- If we ever needed continuous reactive properties (e.g., menu progress driving a WebGL uniform, parallax offset, etc. — anything where downstream consumers need a scalar `0..1`).
- If we moved to a state-machine-based animation library (Framer Motion-style) across the rest of the codebase.

None of those apply today.

## Reference: shape of the rejected plan

```ts
// state
private menuTarget = 0
private menuProgress = 0
private menuSettled = true

// in init
RAFCollection.add(this.boundUpdate)

// in update(delta)
if (Math.abs(this.menuTarget - this.menuProgress) < EPSILON) {
  if (!this.menuSettled) { this.menuProgress = this.menuTarget; this.applyMenuProgress(); this.onSettled(); }
  return
}
const t = 1 - Math.exp(-LERP_RATE * delta)
this.menuProgress += (this.menuTarget - this.menuProgress) * t
this.applyMenuProgress()

// applyMenuProgress() reads getBoundingClientRect, lerps every prop, gsap.sets each
```

See git history at the time of this doc's creation for the full plan in `.claude/plans/concurrent-honking-wind.md`.
