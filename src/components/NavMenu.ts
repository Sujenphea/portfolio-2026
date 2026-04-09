import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

const CLOSED_CLIP = "inset(0% 0% 100% 100% round 10px)"
const OPEN_CLIP = "inset(0% 0% 0% 0% round 10px)"

interface MenuElements {
  panel: HTMLElement
  panelBg: HTMLElement
}

export function initNavMenu(nav: HTMLElement, els: MenuElements) {
  const { panel, panelBg } = els

  const mobileLinks = Array.from(nav.querySelectorAll("[data-main-nav-mobile-item]")) as HTMLAnchorElement[]
  const mobileLabels = Array.from(nav.querySelectorAll("[data-main-nav-mobile-label]")) as HTMLElement[]

  const splits = mobileLabels.map((label) => new SplitText(label, { type: "chars" }))
  const chars = splits.flatMap((s) => s.chars)

  gsap.set(chars, { display: "inline-block", yPercent: 110, autoAlpha: 0 })
  gsap.set(panelBg, { clipPath: CLOSED_CLIP })

  return { mobileLinks, chars }
}

export function buildMenuTimeline(els: MenuElements, chars: Element[]) {
  const { panel, panelBg } = els

  const tl = gsap.timeline({
    paused: true,
    onStart: () => {
      panel.hidden = false
      panel.classList.remove("pointer-events-none")
    },
    onReverseComplete: () => {
      panel.hidden = true
      panel.classList.add("pointer-events-none")
    },
  })

  tl.to(panelBg, { clipPath: OPEN_CLIP, duration: 0.65, ease: "power3.inOut" }, 0).to(
    chars,
    { yPercent: 0, autoAlpha: 1, duration: 0.45, ease: "power2.out", stagger: 0.02 },
    0.22
  )

  return tl
}
