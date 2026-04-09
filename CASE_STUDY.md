# Atlas — High-Fidelity Landing Page Architecture

**Role:** Solo Frontend Engineer
**Stack:** Astro 5.12 · Three.js · GSAP + ScrollTrigger + SplitText · Lenis · Tailwind CSS v4 · TypeScript · Vercel

---

## Problem Statement & Constraints

Atlas is a single-page marketing site for a website-cloning workspace. The engineering challenge: build a scroll-driven, animation-heavy landing page with a 3D WebGL hero — **without any UI framework runtime**.

Astro SSG compiles to static HTML at build time. There is no React, no Vue, no virtual DOM. All client-side interactivity is imperative vanilla TypeScript wired up through `<script>` tags and direct DOM manipulation. This constraint forces explicit lifecycle management: every event listener has a matching teardown, every RAF callback has a removal path, and there is no framework to absorb memory leaks.

The result is a codebase where performance characteristics are visible in the code rather than hidden behind framework abstractions.

---

## Architecture Overview

The application is organized in three layers:

```
Astro SSG (static HTML)
  └── AppManager singleton (boot orchestrator)
        ├── WebGL Engine (Three.js scene, renderers, shaders)
        ├── DOM Manager Layer (page-specific animation controllers)
        └── Scroll / Animation Layer (Lenis + GSAP + DomScrollManager)
```

**Boot sequence:** `baseLayout.astro` loads `AppManager.ts` via a `<script>` tag. AppManager instantiates Lenis (with `autoRaf: false`), DomScrollManager, WebglEngine, RouteManager, and PreloaderManager, then enters the RAF loop.

**Global state — Properties singleton:** A static class holds all shared state: `lenis`, `domScrollManager`, `routeManager`, `gl`, `globalUniforms`, `viewportWidth/Height`, `deltaTime`, `time`. This replaces React context or any reactive store. Zero dependencies, zero bundle cost — but global mutable state that's hard to test in isolation.

**Single RAF ownership:** AppManager owns the only `requestAnimationFrame` loop. Each frame:
1. Compute `deltaTime` (capped at `1/20s` to prevent physics explosions after tab switches)
2. Drive `lenis.raf()` manually
3. Iterate `RAFCollection` callbacks
4. Update WebGL engine
5. Run `Input.postUpdate()` to reset per-frame deltas

This explicit ordering ensures scroll position is always fresh before any consumer reads it.

---

## Animation Strategy — Why These Techniques

Every animation in Atlas was chosen to solve a specific perception problem. The goal isn't motion for its own sake — it's using the right tool for the spatial or temporal cue the user needs.

### 3D Card Fan (WebGL) over CSS 3D Transforms

The hero carousel needed true perspective foreshortening, per-vertex shader deformation (the "bend" on fast spins), and raycasted hover detection that correctly handles overlapping geometry. CSS `transform: perspective()` can rotate elements in 3D, but it can't deform mesh vertices, can't resolve which of 8 overlapping elements the cursor is actually over (z-depth raycast), and can't drive shader uniforms like `u_spread` and `u_darken` that create the interactive spread-on-hover effect. Three.js is heavy, but the interaction model requires a real 3D pipeline.

### Verlet Physics (Pill Chain) over Spring Animations

The pill chain needed **emergent chain behavior** — when one pill moves, connected pills follow through constraint propagation, not through individually scripted motion. GSAP springs or CSS `spring()` easing could animate individual elements, but they can't model the coupling between elements: the rope tension, the asymmetric sway, the way force transfers through the chain with natural delay. Verlet integration gives this for ~80 lines of code. The chain looks organic because it *is* a physics simulation, not a choreographed sequence.

### Canvas Particle Dissolution (VanishText) over CSS Animations

The vanish effect scatters thousands of individual pixels with gravity, random velocity, and per-particle alpha decay. CSS can animate opacity and transform on DOM elements, but not on individual pixels of rendered text. A DOM-based approach (one `<span>` per character with staggered transforms) would top out at ~50 elements before layout cost becomes visible. Canvas `ImageData` buffer writes handle thousands of particles with a single `putImageData()` per frame — the rendering cost is constant regardless of particle count.

### SplitText Line Reveal (Accordion) over Height Animation

A simple `height: 0 → auto` transition would reveal content as a sliding block. SplitText breaks the answer into individual lines, each wrapped in an overflow-hidden container, then staggers them with `yPercent: 100 → 0`. The difference is **reading rhythm** — lines appear in the order the eye reads them, drawing attention to content rather than just revealing a container. The 0.06s stagger is fast enough to feel responsive but slow enough that the eye tracks the motion downward.

### Coordinate-Space Transition (Preloader) over CSS FLIP

The preloader-to-scene handoff crosses rendering contexts — from a CSS-positioned `<img>` to a Three.js `Mesh` in WebGL world-space. A true FLIP animation requires both states to exist in the same coordinate system (DOM). Here, the transition bridges 2D screen pixels to 3D world units via camera projection math. This isn't a stylistic choice — it's the only way to make a DOM element appear to "become" a WebGL object.

### Scroll-Driven GSAP over CSS Scroll-Driven Animations

CSS `animation-timeline: scroll()` (2024) can drive keyframes from scroll position, but the project needs ScrollTrigger's `start`/`end` markers, pin support, and integration with SplitText and imperative timelines. GSAP also provides consistent behavior across Safari (which has incomplete scroll-driven animation support) and gives fine-grained control over when animations initialize and tear down — important for a site where sections register and unregister scroll triggers during route transitions.

---

## Deep Dive: Preloader → Scene Transition

**Problem:** Seamlessly hand off from a CSS/GSAP preloader (2D image stack) to a Three.js 3D card fan, making the preloader image appear to "become" the first card.

**Approach — coordinate-space conversion, not FLIP:** This is not a First-Last-Invert-Play animation. Instead, it converts screen-space pixels to Three.js world-space coordinates:

1. **Asset loading completes** → Loader signals `onBeforeResolve` → WebglEngine calls `buildScene()`, creating 8 card meshes at `scale(0)` with `u_opacity: 0`.

2. **Preloader animation completes** → Loader signals `onLoadAnimationComplete` → `HomeRenderer.transitionIn()` fires.

3. **Screen-to-world conversion:** Reads the preloader element's `getBoundingClientRect()`, then converts to world-space:
   ```
   wx = ((rect.left + rect.width/2 - vw/2) / vw) * worldW
   wy = ((vh/2 - (rect.top + rect.height/2)) / vh) * worldH
   sw = ((rect.width / vw) * worldW) / PLANE_WIDTH
   ```

4. **All 8 meshes positioned at the preloader's world-space point**, only mesh 0 visible (`u_opacity: 1`).

5. **GSAP timeline staggers each mesh:** Rotation to fan angle (`angleStep * i`), position to origin, scale to 1, opacity fade-in. Stagger delay: `i * 0.08`.

6. **Simultaneously** — `outerGroup.rotation.x` animates from 0 to `baseRotationX` (the idle tilt), navbar fades in with staggered `y: -20 → 0`, hero text fades up with `y: 40 → 0`.

**Trade-off:** The conversion assumes a fixed camera at z=5 with a specific FOV. Any camera change breaks alignment. Acceptable for a single-page site, but would need parameterization for reuse.

---

## Deep Dive: Scroll-to-Spin Physics & Multi-Layer Parallax

The 3D card carousel combines three input sources into a single rotation:

**Drag rotation:** Mouse/touch delta mapped to velocity — `(deltaPixelX / viewportWidth) * DRAG_SENSITIVITY` with 0.3 lerp smoothing.

**Scroll-to-spin:** Wheel events add to velocity — `deltaY * 0.0003`. Passive listener, no scroll hijacking.

**Momentum & snap:**
- Coast: `velocity *= 0.97` per frame. Speed-dependent friction — fast spins get the full 0.97 (longer coast), slow spins get `0.97 * 0.8` (quicker stop).
- Snap: Below `SNAP_THRESHOLD (0.001)`, a damped spring activates — `velocity += diff * 0.02` with `velocity *= 0.85`. This allows natural overshoot before settling, unlike an ease function that would feel robotic.

**Hover parallax:** Mouse position drives `outerGroup.rotation.x/y` via lerp at factor 0.05 (slow follow). When idle, `parallaxX *= 0.95` — exponential decay creates a "floating" feel without explicit keyframes.

**Spread on hover:** Raycasting identifies the hovered card. Neighbors within `SPREAD_RADIUS (2)` are pushed apart via the `u_spread` shader uniform with distance falloff: `falloff = 1 - abs(wrappedDist) / (SPREAD_RADIUS + 1)`.

**Vertex shader bend:** `u_bend = velocity * 8` applies a sinusoidal deformation along the card's x-axis in the vertex shader. Cards visually "flex" during fast spins, giving the impression of physical momentum.

**Why not a physics library:** The interaction is single-axis rotation with spring snap. Cannon.js would add ~100KB for no benefit. The hand-rolled physics is ~40 lines with tunable constants.

---

## Deep Dive: Verlet Pill Chain

The "audience pills" section has vertically-chained pill elements that react to mouse proximity with physics-based sway.

**Verlet integration:** Each pill has two points (top, bottom). Constraints maintain pill rigidity and inter-pill rope length. 3 constraint-solving iterations per frame ensure stability.

**Mouse interaction:** Velocity-based force transfer. Mouse speed is measured and transferred to nearby points within `MOUSE_RADIUS (250px)`, with **asymmetric scaling: 1.4x horizontal, 0.4x vertical**. This makes the chain sway side-to-side naturally rather than bouncing vertically — matching the visual weight of horizontal pill elements.

**Return spring:** Cubic ease-in (`t^3`) for return strength — normalized displacement is cubed so the pull is strong when far from rest and gentle near rest, creating pendulum-like deceleration. In settling mode (mouse gone), damping increases from 0.99 to 0.9 and return strength increases 12x to prevent lingering oscillation.

**Self-stopping RAF:** The animation loop only runs when the mouse is active. When `isSettled()` returns true (all points within 0.01px of rest), the loop stops and CSS transforms are cleared. Zero CPU cost when the section is idle.

**Mobile bail-out:** `if (window.innerWidth < 768) return` — physics disabled entirely on mobile. No degraded version. Trade-off: mobile users miss the interaction, but touch-based Verlet would need different force tuning and the ROI is low for a subtle hover effect.

---

## Deep Dive: Imperative Accordion

The FAQ section uses an imperative accordion — pure GSAP/SplitText with zero framework involvement.

**Pattern:** Click handler toggles an `isOpen` boolean. One closure holds three values: the boolean, a GSAP timeline reference, and a SplitText reference.

**Open:** SplitText splits the answer into lines, each wrapped in an overflow-hidden div. Lines start at `yPercent: 100, opacity: 0`. Timeline animates height to `auto`, then staggers lines in (`yPercent: 0, opacity: 1`, stagger `0.06s`).

**Close:** Lines fade out (`opacity: 0`), height collapses, then `split.revert()` cleans up all SplitText DOM modifications. `Properties.lenis?.resize()` is called `onComplete` to recalculate scroll height — something framework-based solutions often forget.

**Why no framework:** A React accordion would require `useState` + `useRef` + `useEffect` + a height-measuring library. Here it's 60 lines in a single closure. No reconciliation, no re-renders, no stale closure bugs.

**Trade-off:** No declarative state means no DevTools inspection, no time-travel debugging. For a single accordion on a marketing page, this is appropriate. For a complex app with many interactive components, this pattern would not scale.

---

## Deep Dive: VanishText Canvas Effect

A pixel-level dissolution effect for the CTA input field.

**Technique:** Render text to an offscreen canvas via `fillText()`, extract `ImageData`, build a **Struct-of-Arrays** particle representation:
```typescript
type Particles = {
  x: Float32Array; y: Float32Array;
  vx: Float32Array; vy: Float32Array;
  r: Uint8Array; g: Uint8Array; b: Uint8Array;
  a: Float32Array;
  count: number;
}
```

**Why SoA over Array-of-Objects:** Cache-friendly iteration. The inner loop reads `p.x[i], p.y[i], p.vx[i], p.vy[i]` sequentially from contiguous typed array memory, not hopping between heap-allocated object properties.

**Rendering:** Direct `ImageData.data` buffer writes. Each particle plots a 3x3 block into the buffer array. After updating all particles, a single `putImageData()` call. No `fillRect()` or `arc()` per particle — one bulk write per frame.

**Lifecycle:** Particles scatter with random velocity and gravity (`0.06 * dpr`), alpha decays by 0.02/frame. When all particles reach alpha 0, the canvas is removed, original text is restored with a GSAP fade-in, and `vanish:done` CustomEvent is dispatched for external composition.

---

## Scroll & DOM Performance Architecture

**Lenis integration:** `autoRaf: false` and `autoResize: false`. AppManager drives `lenis.raf()` manually within its own RAF loop, ensuring scroll position is updated before any animation consumer reads it. No out-of-sync frames.

**DomScrollManager — cached position tracking:**
- `DomRange` wraps `getBoundingClientRect()` with a `needsUpdate` flag. Positions are only recalculated on resize or explicit request.
- Elements tracked in a `WeakMap<HTMLElement, DomRange>` (automatic GC when elements are removed) plus a `Set<HTMLElement>` (for iteration).
- Scroll-relative ratios (`screenRatio`, `showScreenOffset`, `hideScreenOffset`) computed once per frame per element, not per consumer.

**IntersectionObserver:** `rootMargin: "10% 0px"` with 5 thresholds `[0, 0.25, 0.5, 0.75, 1]`. The 10% root margin pre-triggers animations slightly before elements enter the viewport, avoiding visible pop-in.

**Batched updates:** `requestUpdate(el)` queues elements into a `Set`, processed in a single RAF callback. Prevents layout thrashing when multiple elements request position updates in the same frame.

**Deterministic cleanup:** Every 100 scroll events, `DomScrollManager.cleanup()` removes elements no longer in the DOM. Counter-based, not random.

---

## Routing & Lifecycle Management

**Custom SPA router (RouteManager):** Intercepts internal `<a>` clicks, uses `fetch` + `DOMParser` to load page content, swaps DOM via `replaceChildren()`, updates History API. Prefetches on `mouseenter`.

**Accessibility:**
- `aria-live="polite"` region announces "Navigated to {title}" on route change
- Focus reset to `<main>` (or `[role="main"]`) after navigation
- `<title>` and OG meta tags updated dynamically from fetched document metadata

**Dual lifecycle — WebGL persists, DOM is per-route:**
- WebGL renderers follow: `setup → load → buildScene → enable → transitionIn → transitionOut → destroy`
- DOM managers follow: `init → transitionIn → destroy`
- WebGL scenes persist across routes (expensive to recreate). DOM managers are cheap to create/destroy per route.

---

## Asset Loading Strategy

**Unified Loader class:** Wraps TextureLoader, GLTFLoader, KTX2Loader, VideoTexture, and more into a single promise-based API with **URL-keyed deduplication** — calling `loadTexture("/img.png")` twice returns the same promise.

**Timeout resilience:** Every asset is wrapped with `withTimeout(promise, 30_000)`. In development (`import.meta.env.DEV`), timeouts reject — fail fast. In production, timeouts resolve with `undefined` — graceful degradation that never blocks the page for one slow CDN asset.

**Progress tracking:** Per-asset completion increments a counter: `(100 * completed) / total`. PreloaderManager smooths this with lerp: `smoothValue += (value - smoothValue) * 0.1` — prevents jittery progress bars from uneven asset sizes.

**Font loading:** `document.fonts.ready` is added to the promise queue, ensuring SplitText measurements happen after font rendering is complete. Without this, line splits would measure with fallback font metrics and break on swap.

**MinSignal event system:** Lightweight pub/sub with `add()`, `addOnce()`, `remove()`. 5 loader signals (`onProgress`, `onBeforeResolve`, `onAfterResolve`, `onLoadAnimationComplete`, `onTimeout`), 4 input signals (`onDown`, `onDrag`, `onUp`, `onScroll`), 2 routing signals (`onNewRoute`, `onRouteChange`), plus native `vanish:done` CustomEvent. No event bus complexity.

---

## Accessibility & Quality

**Automated testing:** Playwright + Axe Core with WCAG 2AA compliance, color contrast, and heading hierarchy tests.

**Skip-to-content:** `<a href="#home">` with `focus:translate-y-0` pattern — visually hidden until tab-focused.

**prefers-reduced-motion:** CSS media query disables all CSS `animation-duration` and `transition-duration` to `0.01ms`. **Gap:** JS-driven GSAP and Three.js animations are not gated on this media query — a real accessibility gap that should be addressed.

**WebGL fallback:** `try/catch` around `new WebglEngine()`. If WebGL is unavailable, page content is shown immediately (`opacity: 1`), preloader is removed, and navigation is made visible. The page remains fully functional without 3D.

**Canvas accessibility:** The WebGL canvas is decorative — screen readers skip it. Route changes are announced via `aria-live` region.

---

## Responsive Strategy

6 Tailwind breakpoints — all responsive behavior is handled through utility classes, not separate component implementations:

| Breakpoint | Width | Purpose |
|---|---|---|
| `sm` | 320px | Base mobile |
| `md` | 480px | Large mobile |
| `lg` | 768px | Primary — tablet/desktop split |
| `xl` | 1024px | Desktop |
| `2xl` | 1280px | Wide desktop |
| `3xl` | 1536px | Max container width |

**Centralized typography:** `textStyles.ts` exports pre-composed responsive class strings via `cn()` (clsx + tailwind-merge). Components import `headingSectionLg`, `textSubtitle`, etc. instead of inlining breakpoint classes — a single source of truth for type scale.

**WebGL responsiveness:** `expandTargetZ` (click-zoom depth) scales based on viewport — `1.2` below 768px, `2.5` above. The 3D scene's vertical position is recalculated on resize by reading `#hero-viewport`'s `getBoundingClientRect()` and converting to world-space offset.

---

## Honest Trade-offs

**Three.js bundle (~754KB):** For 8 textured planes with a custom shader, this is heavy. Raw WebGL would eliminate the dependency but add significant boilerplate for texture loading, raycasting, and postprocessing. Tree-shaking helps but Three.js internals are deeply coupled. For a portfolio piece demonstrating Three.js skill, the trade-off is acceptable. For production, I'd evaluate raw WebGL or a lighter abstraction.

**Global mutable state (Properties singleton):** Simple and zero-dependency, but no dependency injection, no testability without mocking globals. For a single-page site this is pragmatic. For a larger application, I'd refactor to an AppContext pattern with explicit dependencies.

**prefers-reduced-motion not gated on JS animations:** The CSS media query handles transitions and animations, but GSAP timelines and the Three.js RAF loop run regardless. All animation entry points should check `matchMedia('(prefers-reduced-motion: reduce)')` and provide static or simplified alternatives.

**No below-fold code splitting:** All client JS loads upfront. Lazy-loading section scripts via dynamic `import()` triggered by IntersectionObserver could reduce initial parse time for the 13 sections below the hero.

**Safari video workarounds:** The Loader has significant Safari-specific code (reload on `loadedmetadata`, `suspend` handler for user interaction requirement). Battle-tested but adds complexity that should be better documented and integration-tested.

---

## Key Metrics

### Lighthouse Scores (Desktop, Vercel CDN)

| Metric | Score |
|---|---|
| **Performance** | 98 |
| **Accessibility** | 95 |
| **SEO** | 100 |
| **CLS** | 0.00 |

### Core Web Vitals (Desktop)

| Metric | Value |
|---|---|
| First Contentful Paint | 512 ms |
| Largest Contentful Paint | 981 ms |
| Speed Index | 1,175 ms |
| Total Blocking Time | 0 ms |
| Cumulative Layout Shift | 0.00 |

### Core Web Vitals (Simulated Mobile 4G, 4x CPU throttle)

| Metric | Value |
|---|---|
| First Contentful Paint | 2,391 ms |
| Largest Contentful Paint | 5,309 ms |
| Speed Index | 4,033 ms |
| Total Blocking Time | 1 ms |
| Cumulative Layout Shift | 0.00 |

The mobile LCP is penalized by Three.js bundle size (~772 KB) and 4x CPU throttling during script evaluation. TBT remains near-zero in both profiles because the main thread never blocks on long tasks — the RAF loop yields every frame and all heavy initialization is deferred behind the preloader.

### Architecture

| Metric | Value |
|---|---|
| Rendering | SSG + Vercel CDN, zero server runtime |
| Components | 22 Astro components, 13 page sections |
| Breakpoints | 6 (320px – 1536px) |
| Image optimization | Responsive WebP with `srcset` (640w/1280w variants); source PNGs 1.1MB → WebP 20-57KB per image |
| State management | Zero external libraries — Properties singleton + manager pattern |
| Event system | 12+ MinSignal events + native CustomEvents |
| A11y | Lighthouse 95; Playwright + Axe Core WCAG 2AA; `prefers-reduced-motion` (CSS); skip-to-content; aria-live route announcements |
| Frame budget | Delta time capped at 1/20s to prevent physics instability |
| Scroll cleanup | Deterministic — every 100 scroll events |
| WebGL fallback | Graceful degradation when unavailable |

---

## Conclusion

This project prioritizes **explicit control over convenience**. Every animation frame is manually orchestrated, every event listener has a cleanup path, and the architecture separates WebGL rendering from DOM management with clean lifecycle boundaries. The trade-off is verbosity — but the result is a codebase where performance characteristics are visible and debuggable, not hidden behind framework abstractions.

The deliberate choice to avoid React or any UI framework is not anti-framework dogma — it's a constraint that forces deeper understanding of the browser platform: RAF scheduling, layout thrashing, memory lifecycle, scroll performance. These are the skills that transfer regardless of which framework ships next.
