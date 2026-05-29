import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

type MenuElements = {
  panel: HTMLElement
  frame: HTMLElement
  toggle: HTMLElement
}

type BuildContext = {
  panel: HTMLElement
  frame: HTMLElement
  toggle: HTMLElement
  chars: Element[]
  socialItems: HTMLElement[]
}

export function initNavMenu(nav: HTMLElement, els: MenuElements) {
  const { panel, frame, toggle } = els

  const mobileLinks = Array.from(nav.querySelectorAll("[data-main-nav-mobile-item]")) as HTMLAnchorElement[]
  const mobileLabels = Array.from(nav.querySelectorAll("[data-main-nav-mobile-label]")) as HTMLElement[]
  const socialItems = Array.from(nav.querySelectorAll("[data-mobile-nav-social-item]")) as HTMLElement[]

  const splits = mobileLabels.map((label) => new SplitText(label, { type: "words,chars" }))
  const chars = splits.flatMap((s) => s.chars)

  // initial hidden state for everything that animates in
  gsap.set(chars, { display: "inline-block", yPercent: 110, autoAlpha: 0 })
  gsap.set(socialItems, { yPercent: 30, autoAlpha: 0 })
  gsap.set(frame, { autoAlpha: 0 })

  let tl: gsap.core.Timeline | null = null
  let dirty = false

  const ensureTl = () => {
    if (tl && !dirty) return tl
    tl?.kill()
    tl = buildMenuTimeline({ panel, frame, toggle, chars, socialItems })
    dirty = false
    return tl
  }

  // resize invalidates the cached timeline; next play() rebuilds with fresh dims
  window.addEventListener("resize", () => {
    dirty = true
  })

  return {
    mobileLinks,
    play: () => ensureTl().play(),
    reverse: () => {
      // close uses whatever tl was built for the open we're reversing — don't rebuild here
      if (!tl) return
      tl.reverse()
    },
  }
}

function buildMenuTimeline(ctx: BuildContext) {
  const { panel, frame, toggle, chars, socialItems } = ctx

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches

  if (reduced) return buildReducedTimeline(panel, frame, chars, socialItems)

  const tl = gsap.timeline({
    paused: true,
    onStart: () => {
      panel.hidden = false
      panel.classList.remove("pointer-events-none")
      applyFrameStart(frame, toggle)
    },
    onReverseComplete: () => {
      panel.hidden = true
      panel.classList.add("pointer-events-none")
    },
  })

  // autoAlpha snaps on so the frame is visible for the whole morph
  tl.to(frame, { autoAlpha: 1, duration: 0.1, ease: "none" }, 0)

  // frame morph: position + size + per-corner radii. Plain values resolve at
  // build time; ensureTl() rebuilds on resize so dims stay fresh.
  tl.to(
    frame,
    {
      top: 0,
      left: 0,
      width: panel.clientWidth,
      height: panel.clientHeight,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 24,
      borderBottomLeftRadius: 10,
      borderBottomRightRadius: 10,
      duration: 0.6,
      ease: "power3.inOut",
    },
    0
  )

  // nav link chars stagger in once frame is ~60% morphed
  tl.to(chars, { yPercent: 0, autoAlpha: 1, duration: 0.3, ease: "power2.out", stagger: 0.01 }, 0.36)

  // socials slide-up ~0.2s after nav chars start
  tl.to(socialItems, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "power2.out", stagger: 0.06 }, 0.56)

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

function buildReducedTimeline(panel: HTMLElement, frame: HTMLElement, chars: Element[], socialItems: HTMLElement[]) {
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
