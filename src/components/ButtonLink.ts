import gsap from "gsap"
import { SplitText } from "gsap/SplitText"
import { prefersReducedMotion } from "../utils/motion"

gsap.registerPlugin(SplitText)

// Real-time durations for the progress tween.
const HOVER_DURATION = 0.5
const HOVER_EASE = "expo.out"
const EXIT_DURATION = 0.45
const EXIT_EASE = "power2.out"

// Internal timeline shape (in progress units 0-1).
const CHAR_DELAY = 0.08
const CHAR_DURATION = 0.7
const CHAR_STAGGER = 0.018

// Drape geometry. The fill descends from above with an angled leading edge,
// then the clip-path straightens as it lands. Right side is shorter so the
// left side leads as it drops in.
const CLIP_RAKED = "polygon(0% 0%, 100% 0%, 100% 70%, 0% 100%)"
const CLIP_FLAT = "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)"

/* -------------------------------------------------------------------------- */
/*                                    utils                                   */
/* -------------------------------------------------------------------------- */
function shouldSkip(): boolean {
  if (typeof window === "undefined") return true
  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = prefersReducedMotion()
  return isTouch || reducedMotion
}

export function setupButtonLinks(root: ParentNode): ButtonLinkAnim[] {
  if (shouldSkip()) return []
  const instances: ButtonLinkAnim[] = []
  root.querySelectorAll<HTMLElement>("[data-button-link]").forEach((el) => {
    instances.push(new ButtonLinkAnim(el))
  })
  return instances
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class ButtonLinkAnim {
  private el: HTMLElement
  private fill: HTMLElement
  private defaultSplit: SplitText
  private hoverSplit: SplitText
  private hoverTl: gsap.core.Timeline

  private play = () => {
    gsap.to(this.hoverTl, {
      progress: 1,
      duration: HOVER_DURATION,
      ease: HOVER_EASE,
      overwrite: true,
    })
  }

  private leave = () => {
    gsap.to(this.hoverTl, {
      progress: 0,
      duration: EXIT_DURATION,
      ease: EXIT_EASE,
      overwrite: true,
    })
  }

  /* ---------------------------------- main ---------------------------------- */
  constructor(el: HTMLElement) {
    this.el = el

    const fill = el.querySelector<HTMLElement>("[data-btn-fill]")
    const defaultLabel = el.querySelector<HTMLElement>("[data-btn-label-default]")
    const hoverLabel = el.querySelector<HTMLElement>("[data-btn-label-hover]")
    if (!fill || !defaultLabel || !hoverLabel) {
      throw new Error("ButtonLink missing required child elements")
    }
    this.fill = fill

    this.defaultSplit = new SplitText(defaultLabel, { type: "chars" })
    this.hoverSplit = new SplitText(hoverLabel, { type: "chars" })

    // Translate distance = the wrap's pixel height. Fixed px (not yPercent)
    // so small chars (e.g. <sup>) move the same distance as full-size chars.
    const wrapHeight = (defaultLabel.parentElement as HTMLElement).offsetHeight || defaultLabel.offsetHeight

    // Initial state: fill above the button with a raked bottom edge.
    // Chars match the top-down motion: default falls out, hover descends in.
    gsap.set(this.fill, {
      yPercent: -100,
      clipPath: CLIP_RAKED,
      willChange: "transform, clip-path",
    })
    gsap.set(this.defaultSplit.chars, {
      display: "inline-block",
      y: 0,
      willChange: "transform",
    })
    gsap.set(this.hoverSplit.chars, {
      display: "inline-block",
      y: -wrapHeight,
      willChange: "transform",
    })

    // Single timeline describes the full hover state (progress 0 → 1).
    // play() / leave() tween its progress, so interruptions continue smoothly
    // from the current state instead of snapping to t=0.
    this.hoverTl = gsap
      .timeline({ paused: true })
      .to(this.fill, { yPercent: 0, clipPath: CLIP_FLAT, duration: 1, ease: "none" }, 0)
      .to(
        this.defaultSplit.chars,
        { y: wrapHeight, duration: CHAR_DURATION, ease: "none", stagger: CHAR_STAGGER },
        CHAR_DELAY
      )
      .to(this.hoverSplit.chars, { y: 0, duration: CHAR_DURATION, ease: "none", stagger: CHAR_STAGGER }, CHAR_DELAY)

    el.addEventListener("pointerenter", this.play)
    el.addEventListener("pointerleave", this.leave)
    el.addEventListener("focusin", this.play)
    el.addEventListener("focusout", this.leave)
  }

  destroy() {
    this.el.removeEventListener("pointerenter", this.play)
    this.el.removeEventListener("pointerleave", this.leave)
    this.el.removeEventListener("focusin", this.play)
    this.el.removeEventListener("focusout", this.leave)
    this.hoverTl.kill()
    gsap.killTweensOf(this.hoverTl)
    gsap.killTweensOf(this.fill)
    this.defaultSplit.revert()
    this.hoverSplit.revert()
  }
}
