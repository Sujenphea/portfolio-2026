# Portfolio 2026

Personal portfolio at sujen.co. Astro (SSR via Vercel adapter) shell with a persistent Three.js canvas driven by per-route renderers, GSAP for motion, Lenis for smooth scroll.

## Stack

- Astro 5 (`output: "server"`, Vercel adapter, sitemap integration)
- TypeScript 5.8, Tailwind CSS 4 (`@import "tailwindcss"`, `@tailwindcss/vite`)
- Three.js 0.181 + `postprocessing`, GLSL via `vite-plugin-glsl` (minified)
- GSAP 3.13, Lenis 1.3, `min-signal` for event plumbing
- Resend for the contact form API
- Vitest (unit), Playwright + axe-core (e2e + a11y)

## Commands

- `npm run dev` — Astro dev server
- `npm run build` / `npm run preview` — production build / local preview
- `npm test` — Vitest watch · `npm run test:run` — single run · `npm run test:ui` — Vitest UI
- `npm run test:e2e` — Playwright · `:ui` / `:headed` variants available
- No `lint` script — run `npx eslint .` directly when needed

## Architecture

Single-instance managers wired through `src/managers/AppManager.ts`. The WebGL canvas persists across route changes; route transitions orchestrate `currentRenderer.out()` → DOM swap → `nextRenderer.in()`.

- `src/managers/` — `AppManager` (root), `RouteManager` (push-state navigation + transitions), `DomScrollManager` (Lenis bridge)
- `src/experience/webgl.ts` — `WebglEngine`: owns the `WebGLRenderer`, picks a renderer per path, runs the composer
- `src/experience/renderers/` — one per route (`HomeRenderer`, `CraftRenderer`, `EmptyRenderer`, plus `DefaultRenderer`). Each implements `enable / buildHtml / buildScene / in / out / resize`
- `src/experience/common/` — `FBO`, `FBOHelper`, `ThreeUtils`, `sceneDisposer`
- `src/experience/shaders/` — `backgroundShader/`, `postprocessing/`, `videoShader/` (GLSL imported directly)
- `src/domManagers/` — DOM-side counterparts (`HomeDomManager`, `CraftDomManager`, `CaseStudyDomManager`, `NotFoundDomManager`) registered via `PageDomController`. They mount on `.page` elements; `data-page` attribute overrides the route-derived key (used by 404)
- `src/components/Preloader/` — pairs `Preloader.astro` with `PreloaderManager.ts`, driven by progress events from the loader
- `src/utils/properties.ts` — global singleton holding `gl`, `composer`, `loader`, `routeManager`, `dpr`, etc.
- `src/utils/RAFCollection.ts` — central rAF loop registry (unit-tested)

## Pages and sections

- `src/pages/index.astro` — composes home sections in order: `Hero → Intro → Work → Services → Craft → Pricing → Blog → Footer`
- `src/pages/craft.astro`, `src/pages/case-study/{atlas,forma}.astro`, `src/pages/404.astro`
- `src/pages/api/contact.ts` — Resend-backed form endpoint
- `src/layouts/baseLayout.astro` — single layout, owns `<head>`, preloader, nav, footer, global CSS, Lenis CSS

## Component pattern

Astro components carry markup and Tailwind classes; companion `.ts` files (same basename) own the imperative DOM/animation logic. Examples: `WorkSection.astro` + `WorkSection.ts`, `Nav*.astro` + `Nav*.ts`, `ProgressNav.astro` + `ProgressNav.ts`, `BubbleLink.astro` + `BubbleLink.ts`.

When adding a new section:

1. Astro file for markup, scoped `data-*` hooks for queries (avoid class-based selectors)
2. Companion `.ts` module exporting a mount/init function, called from the relevant `DomManager`
3. If the section needs WebGL, extend the matching `Renderer` rather than spinning up a new canvas

## Conventions

- `cn()` from `src/utils/utils.ts` (clsx + tw-merge) for every conditional className — registered in `.prettierrc` `tailwindFunctions`
- DOM queries: prefer `queryOrThrow` / `queryAllOrThrow` / `queryOrNull` from `src/utils/utils.ts` over raw `querySelector`
- Named exports only; no default exports
- Prettier: no semicolons, double quotes, 2-space indent, 120 col, trailing commas (es5). Plugins: `prettier-plugin-astro`, `prettier-plugin-tailwindcss`
- GSAP: register plugins at module scope. Gate motion on reduced-motion via `prefersReducedMotion()` (`src/utils/motion.ts`). For persistent/ScrollTrigger animations use `gsap.matchMedia()` with `(prefers-reduced-motion: no-preference)` / `(prefers-reduced-motion: reduce)` branches and call `mm.revert()` in teardown; for one-shot route transitions branch on `prefersReducedMotion()` and land the final state with a short opacity fade. Clean up timelines/ScrollTriggers/matchMedia in DOM-manager teardown
- Tailwind 4: tokens live in `@theme` blocks in `src/styles/global.css` — never hardcode colors/spacing in markup
- GLSL: import shader files directly (`vite-plugin-glsl` handles bundling and minification); types in `glsl.d.ts`
- Public assets sit under `public/` (`fonts/`, `images/`, `basis/`, `draco/`, `workers/`); reference them with root-absolute paths
- No em dashes in prose content (use hyphens; compound-word hyphens are fine)

## Testing

- Unit tests: `tests/unit/*.test.ts` + `tests/setup.ts` (jest-dom). Mirror the structure when adding utilities
- E2E: `tests/e2e/navigation.spec.ts`, `tests/accessibility.test.ts` (axe-core via `vitest-axe` / `@axe-core/playwright`)
- Run the relevant suite when changing route transitions, the preloader, or anything that touches a11y attributes on the canvas / nav

## Docs

- `.docs/` — design notes for in-flight work (e.g. `work-section-hover-preview.md`)
- `src/pages/case-study/README.md`, `src/pages/case-study/work-section-hover-preview.md` — section-level specs
- `CASE_STUDY.md` (root) — long-form case study content

## Commit messages

Format: `[type]: [scope] - [message]` (≤80 chars). Types: `fix`, `feat`, `refactor`, `style`, `chore`, `docs`. Scope is the component/section/system (`work`, `nav`, `webgl`, `preloader`, `styles`). Be precise; skip filler verbs.

Examples from history: `feat: services - section scroll animation`, `fix: work - timing`.
