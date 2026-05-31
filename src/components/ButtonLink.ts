import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

const MAGNETIC_STRENGTH = 0.35 // fraction of cursor offset
const MAGNETIC_MAX = 10 // px cap on translate
const MAGNETIC_DURATION = 0.65 // quickTo ease duration

const ENTER_DURATION = 0.45
const ENTER_EASE = "expo.out"
const CHAR_DURATION = 0.28
const CHAR_STAGGER = 0.012
const CHAR_DELAY = 0.06

const EXIT_DURATION = 0.45
const EXIT_EASE = "power2.out"

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/* -------------------------------------------------------------------------- */
/*                                    utils                                   */
/* -------------------------------------------------------------------------- */
function shouldSkip(): boolean {
  if (typeof window === "undefined") return true
  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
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
  private enterTl: gsap.core.Timeline
  private exitTl: gsap.core.Timeline
  private xTo: (v: number) => void
  private yTo: (v: number) => void
  private isInside = false

  private play = () => {
    console.log("dbg - play")
    this.isInside = true
    this.exitTl.pause()
    this.enterTl.restart()
  }

  private leave = () => {
    console.log("dbg - leave")
    this.isInside = false
    this.enterTl.pause()
    this.exitTl.restart()
    this.xTo(0)
    this.yTo(0)
  }

  private onMove = (e: PointerEvent) => {
    if (!this.isInside) return
    const rect = this.el.getBoundingClientRect()
    const dx = e.clientX - (rect.left + rect.width / 2)
    const dy = e.clientY - (rect.top + rect.height / 2)
    this.xTo(clamp(dx * MAGNETIC_STRENGTH, -MAGNETIC_MAX, MAGNETIC_MAX))
    this.yTo(clamp(dy * MAGNETIC_STRENGTH, -MAGNETIC_MAX, MAGNETIC_MAX))
  }

  /* ---------------------------------- main ---------------------------------- */
  constructor(el: HTMLElement) {
    this.el = el
    console.log("dbg - eL: ", el)

    const fill = el.querySelector<HTMLElement>("[data-btn-fill]")
    const defaultLabel = el.querySelector<HTMLElement>("[data-btn-label-default]")
    const hoverLabel = el.querySelector<HTMLElement>("[data-btn-label-hover]")
    if (!fill || !defaultLabel || !hoverLabel) {
      throw new Error("ButtonLink missing required child elements")
    }
    this.fill = fill

    this.defaultSplit = new SplitText(defaultLabel, { type: "chars" })
    this.hoverSplit = new SplitText(hoverLabel, { type: "chars" })

    // Translate distance = the wrap's pixel height. Using a fixed px value (not yPercent)
    // ensures small chars (e.g. <sup>) move the same distance as full-size chars, so all
    // chars fully exit the overflow-clipped wrap.
    const wrapHeight = (defaultLabel.parentElement as HTMLElement).offsetHeight || defaultLabel.offsetHeight

    gsap.set(this.defaultSplit.chars, { display: "inline-block", y: 0 })
    gsap.set(this.hoverSplit.chars, { display: "inline-block", y: wrapHeight })
    gsap.set(this.fill, { yPercent: 100 })

    this.enterTl = gsap
      .timeline({ paused: true })
      .to(this.fill, { yPercent: 0, duration: ENTER_DURATION, ease: ENTER_EASE }, 0)
      .to(
        this.defaultSplit.chars,
        { y: -wrapHeight, duration: CHAR_DURATION, ease: ENTER_EASE, stagger: CHAR_STAGGER },
        CHAR_DELAY
      )
      .to(this.hoverSplit.chars, { y: 0, duration: CHAR_DURATION, ease: ENTER_EASE, stagger: CHAR_STAGGER }, CHAR_DELAY)

    this.exitTl = gsap
      .timeline({ paused: true })
      .to(this.fill, { yPercent: 100, duration: EXIT_DURATION, ease: EXIT_EASE }, 0)
      .to(this.defaultSplit.chars, { y: 0, duration: EXIT_DURATION, ease: EXIT_EASE }, 0)
      .to(this.hoverSplit.chars, { y: wrapHeight, duration: EXIT_DURATION, ease: EXIT_EASE }, 0)

    this.xTo = gsap.quickTo(el, "x", { duration: MAGNETIC_DURATION, ease: "power3" })
    this.yTo = gsap.quickTo(el, "y", { duration: MAGNETIC_DURATION, ease: "power3" })

    el.addEventListener("pointerenter", this.play)
    el.addEventListener("pointerleave", this.leave)
    el.addEventListener("pointermove", this.onMove, { passive: true })
    el.addEventListener("focusin", this.play)
    el.addEventListener("focusout", this.leave)
  }

  destroy() {
    this.el.removeEventListener("pointerenter", this.play)
    this.el.removeEventListener("pointerleave", this.leave)
    this.el.removeEventListener("pointermove", this.onMove)
    this.el.removeEventListener("focusin", this.play)
    this.el.removeEventListener("focusout", this.leave)
    this.enterTl.kill()
    this.exitTl.kill()
    gsap.killTweensOf(this.el)
    gsap.killTweensOf(this.fill)
    this.defaultSplit.revert()
    this.hoverSplit.revert()
  }
}
