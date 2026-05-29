# Mobile Nav Morph Animation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mobile nav open transition with a morphing frame (hamburger button shape → panel rect with asymmetric corners, bg filling in lockstep) and full two-group item stagger (char split on big nav links; slide-up on socials).

**Architecture:** A single paused GSAP timeline owns three phases: (1) frame morph (size + per-corner border-radius + `autoAlpha`), (2) nav link char stagger via `SplitText`, (3) socials slide-up stagger. The frame's "from" rect is measured from the hamburger button via `getBoundingClientRect()` inside the timeline's `onStart`, so it tracks viewport changes between opens. `Nav.astro` passes the toggle button element down to `initNavMenu` for measurement.

**Tech Stack:** GSAP 3.13, `SplitText` plugin, Astro 5, Tailwind CSS 4. No new dependencies.

**Spec:** `.docs/mobile-nav-morph-animation.md`

**Single commit:** The change spans three files (`NavMenu.astro`, `NavMenu.ts`, `Nav.astro`) and the menu animation only works correctly once all three are updated. Do the full change in one task and commit at the end.

---

### Task 1: Rebuild mobile nav morph + full item stagger

**Files:**
- Modify: `src/components/NavMenu.astro` (whole file)
- Modify: `src/components/NavMenu.ts` (whole file)
- Modify: `src/components/Nav.astro:42-48`

---

- [ ] **Step 1: Update `NavMenu.astro` markup**

Replace the contents of `src/components/NavMenu.astro` with:

```astro
---
import { sectionInnerCSS } from "../utils/textStyles"
import { cn } from "../utils/utils"

interface NavItem {
  label: string
  href: string
}

interface Props {
  items: NavItem[]
}

const { items } = Astro.props
---

<div
  id="mobile-nav-panel"
  data-mobile-nav-panel
  class={cn("fixed top-4 right-5 left-5 h-[calc(100vh-4rem)]", "pointer-events-none z-[0]", "xl:hidden")}
>
  <div class="relative h-full">
    <!-- morphing frame: bordered + bg, animates from hamburger rect to panel rect -->
    <div
      data-mobile-nav-frame
      class={cn(
        "absolute top-0 left-0",
        "pointer-events-none",
        "border border-[#373737]/50 bg-neutral-800"
      )}
    ></div>

    <div
      data-mobile-nav-content
      class={cn(sectionInnerCSS, "relative z-[1] h-full pt-10", "p-6", "flex flex-col justify-between")}
    >
      <div class="flex flex-col gap-2">
        {
          items.map((item) => (
            <a
              data-main-nav-mobile-item
              href={item.href}
              class={cn("overflow-hidden px-2 py-3", "text-[40px] leading-none font-medium")}
            >
              <p data-main-nav-mobile-label>{item.label}</p>
            </a>
          ))
        }

        <a
          data-main-nav-mobile-item
          href={"/#footer"}
          class={cn("overflow-hidden px-2 py-3", "text-[40px] leading-none font-medium")}
        >
          <p data-main-nav-mobile-label>Get in Touch</p>
        </a>
      </div>

      <!-- socials -->
      <div data-mobile-nav-socials class="flex flex-col justify-start gap-2">
        <div data-mobile-nav-social-item class="text-[14px] text-[#878787]">Socials</div>

        <div class={cn("flex flex-col justify-start gap-2", "text-[18px] text-white")}>
          <div data-mobile-nav-social-item class="py-1">Twitter</div>
          <div data-mobile-nav-social-item class="py-1">LinkedIn</div>
          <div data-mobile-nav-social-item class="py-1">Instagram</div>
        </div>
      </div>
    </div>
  </div>
</div>
```

Notes on the changes vs. the current file:
- Removed `data-mobile-nav-bg` element and the asymmetric corner classes on its parent (the frame element owns those now).
- Added `data-mobile-nav-frame` as the first child of `.relative.h-full`. It's `absolute top-0 left-0` with no width/height set — JS sets those at open time.
- Changed "Get in Touch" from `<span>` to `<p data-main-nav-mobile-label>` so it joins the char-split group.
- Added `data-mobile-nav-socials` wrapper and `data-mobile-nav-social-item` on the heading + three social links.
- Moved `pt-10` from the bg's parent onto the content div so the content stays positioned the same way.

---

- [ ] **Step 2: Replace `NavMenu.ts` with the morph implementation**

Replace the contents of `src/components/NavMenu.ts` with:

```ts
import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

type MenuElements = {
  panel: HTMLElement
  frame: HTMLElement
  toggle: HTMLElement
}

export function initNavMenu(nav: HTMLElement, els: MenuElements) {
  const { frame } = els

  const mobileLinks = Array.from(nav.querySelectorAll("[data-main-nav-mobile-item]")) as HTMLAnchorElement[]
  const mobileLabels = Array.from(nav.querySelectorAll("[data-main-nav-mobile-label]")) as HTMLElement[]
  const socialItems = Array.from(nav.querySelectorAll("[data-mobile-nav-social-item]")) as HTMLElement[]

  const splits = mobileLabels.map((label) => new SplitText(label, { type: "chars" }))
  const chars = splits.flatMap((s) => s.chars)

  // initial hidden state for everything that animates in
  gsap.set(chars, { display: "inline-block", yPercent: 110, autoAlpha: 0 })
  gsap.set(socialItems, { yPercent: 30, autoAlpha: 0 })
  gsap.set(frame, { autoAlpha: 0 })

  return { mobileLinks, chars, socialItems }
}

type BuildContext = {
  panel: HTMLElement
  frame: HTMLElement
  toggle: HTMLElement
  chars: Element[]
  socialItems: HTMLElement[]
}

export function buildMenuTimeline(ctx: BuildContext) {
  const { panel, frame, toggle, chars, socialItems } = ctx

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches

  if (reduced) return buildReducedTimeline(panel, frame, chars, socialItems)

  const tl = gsap.timeline({
    paused: true,
    onStart: () => {
      panel.hidden = false
      panel.classList.remove("pointer-events-none")
      // re-measure button on every open; viewport may have changed
      applyFrameStart(frame, toggle)
    },
    onReverseComplete: () => {
      panel.hidden = true
      panel.classList.add("pointer-events-none")
    },
  })

  // frame morph: position + size + per-corner radii + autoAlpha
  tl.to(
    frame,
    {
      top: 0,
      left: 0,
      width: () => panel.clientWidth,
      height: () => panel.clientHeight,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 24,
      borderBottomLeftRadius: 10,
      borderBottomRightRadius: 10,
      autoAlpha: 1,
      duration: 0.6,
      ease: "power3.inOut",
    },
    0
  )

  // nav link chars stagger in once frame is ~60% morphed
  tl.to(
    chars,
    { yPercent: 0, autoAlpha: 1, duration: 0.45, ease: "power2.out", stagger: 0.02 },
    0.36
  )

  // socials slide-up ~0.2s after nav chars start
  tl.to(
    socialItems,
    { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "power2.out", stagger: 0.06 },
    0.56
  )

  return tl
}

function applyFrameStart(frame: HTMLElement, toggle: HTMLElement) {
  const panelEl = frame.parentElement
  if (!panelEl) return

  const panelRect = panelEl.getBoundingClientRect()
  const btnRect = toggle.getBoundingClientRect()

  // frame is positioned absolutely inside the panel; convert button rect to panel-relative coords
  gsap.set(frame, {
    top: btnRect.top - panelRect.top,
    left: btnRect.left - panelRect.left,
    width: btnRect.width,
    height: btnRect.height,
    borderTopLeftRadius: btnRect.width / 2,
    borderTopRightRadius: btnRect.width / 2,
    borderBottomLeftRadius: btnRect.width / 2,
    borderBottomRightRadius: btnRect.width / 2,
    autoAlpha: 0,
  })
}

function buildReducedTimeline(
  panel: HTMLElement,
  frame: HTMLElement,
  chars: Element[],
  socialItems: HTMLElement[]
) {
  const tl = gsap.timeline({
    paused: true,
    onStart: () => {
      panel.hidden = false
      panel.classList.remove("pointer-events-none")
      // frame snaps to final state, no morph
      const parent = frame.parentElement
      gsap.set(frame, {
        top: 0,
        left: 0,
        width: parent?.clientWidth ?? 0,
        height: parent?.clientHeight ?? 0,
        borderTopLeftRadius: 10,
        borderTopRightRadius: 24,
        borderBottomLeftRadius: 10,
        borderBottomRightRadius: 10,
        autoAlpha: 1,
      })
      // snap items into place so the autoAlpha fade isn't fading hidden offset content
      gsap.set(chars, { yPercent: 0 })
      gsap.set(socialItems, { yPercent: 0 })
    },
    onReverseComplete: () => {
      panel.hidden = true
      panel.classList.add("pointer-events-none")
    },
  })

  tl.to([chars, socialItems].flat(), { autoAlpha: 1, duration: 0.2, ease: "none" }, 0)

  return tl
}
```

Notes:
- `MenuElements` type changed: `panelBg` → `frame`, and `toggle` added (required to measure the "from" rect at open time).
- `initNavMenu` returns the new `socialItems` array; `buildMenuTimeline` now takes a single context object with all the pieces it needs.
- `applyFrameStart` runs in `onStart` so the button rect is fresh each open. It uses panel-relative coordinates because the frame is `position: absolute` inside the panel.
- Reduced-motion branch is a separate, smaller timeline returned early.
- `yPercent` and `autoAlpha` on chars and socials are already set in `initNavMenu`, so the reverse path leaves them tidy (timeline reverses `autoAlpha 1 → 0` and `yPercent 0 → 110/30`).

---

- [ ] **Step 3: Update `Nav.astro` wiring**

In `src/components/Nav.astro`, replace lines 42-48 (the hamburger toggle and mobile menu init blocks) with:

```ts
    /* ----- hamburger toggle ----- */
    const toggleEls = { toggle, dot, lines, topLine, middleLine, bottomLine }
    const { resetToggle, setExpanded, toggleTl } = initNavToggle(toggleEls, isOpenFn)

    /* ----- mobile menu ----- */
    const frame = nav.querySelector("[data-mobile-nav-frame]") as HTMLElement
    const { chars, socialItems, mobileLinks } = initNavMenu(nav, { panel, frame, toggle })
    const menuTl = buildMenuTimeline({ panel, frame, toggle, chars, socialItems })
```

Also remove the now-unused `panelBg` query at the top of the script. Find and delete:

```ts
    const panelBg = nav.querySelector("[data-mobile-nav-bg]") as HTMLElement
```

---

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`

Expected: no NEW errors in `src/components/Nav.astro`, `src/components/NavMenu.ts`, or `src/components/NavMenu.astro`. (Pre-existing errors in `src/domManagers/CaseStudyDomManager.ts` and `tests/accessibility.test.ts` are unrelated to this change and can be ignored.)

If there are new errors in the nav files, fix them before continuing.

---

- [ ] **Step 5: Manual browser verification**

Run: `npm run dev` and open the site at mobile width (< 1024px). If you have a desktop, narrow the window or use devtools to emulate.

Check each of these:

1. **Closed state**: hamburger button visible with its border. No leftover bg or frame artifacts on the page.
2. **Open animation**: tap/click hamburger. Frame visibly grows from the hamburger position to the full panel rect with asymmetric corners (small radius top-left, larger top-right, small bottom corners). Background fills in lockstep — no two-step "border first, then bg" feeling.
3. **All items animate**:
   - Home, Work, Craft, Journal, Get in Touch — each shows a char-by-char rise stagger.
   - "Socials" heading + Twitter / LinkedIn / Instagram — each slides up + fades in (block, not chars).
4. **Close animation**: tap hamburger (or press Escape). Frame shrinks back to hamburger rect, chars and socials reverse cleanly. Nothing snaps or flickers.
5. **Rapid open/close**: spam-click the hamburger. Animation should stay coherent — frame may pause mid-morph and reverse, but no stranded states.
6. **Reduced motion** (optional, requires devtools): emulate `prefers-reduced-motion: reduce`. Open menu — frame appears instantly at panel size, items fade in over ~0.2s with no slide/char stagger.
7. **Resize**: open menu, then resize the viewport, then close, then re-open. Frame "from" rect should still match the (possibly moved) hamburger button on the second open.

If anything is off, fix in place and re-verify.

---

- [ ] **Step 6: Commit**

```bash
git add src/components/NavMenu.astro src/components/NavMenu.ts src/components/Nav.astro
git commit -m "$(cat <<'EOF'
feat: nav - morph frame from hamburger into panel + full item stagger

Frame element grows from the hamburger button rect (measured at open
time) into the panel rect with asymmetric corners; bg fills in lockstep
via the same element. All nav links (now including Get in Touch) char-
stagger, socials heading + links slide up. Reduced-motion path skips
the morph and stagger.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```
