import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Properties } from "../utils/properties"
import { prefersReducedMotion } from "../utils/motion"
import { queryOrNull } from "../utils/utils"

gsap.registerPlugin(ScrollTrigger)

const DURATION = 1.4
const STEPS_PER_ROW = 4

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class PricingSection {
  private _section: HTMLElement
  private _includesEl: HTMLElement | null = null
  private _listEl: HTMLElement | null = null
  private _tearEl: HTMLElement | null = null

  private _tl: gsap.core.Timeline | null = null

  /* --------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
  }

  init() {
    this._includesEl = queryOrNull<HTMLElement>("[data-pricing-includes]", this._section)
    this._listEl = queryOrNull<HTMLElement>("[data-pricing-includes-list]", this._section)
    this._tearEl = queryOrNull<HTMLElement>("[data-pricing-includes-tear]", this._section)
    if (!this._includesEl || !this._listEl || !this._tearEl) return

    const stepCount = (this._listEl.children.length || 1) * STEPS_PER_ROW

    const reduced = prefersReducedMotion()
    if (reduced) {
      gsap.set(this._listEl, { clipPath: "inset(0 0 0% 0)" })
      gsap.set(this._tearEl, { yPercent: 100, y: 0 })
      return
    }

    const list = this._listEl
    const tear = this._tearEl

    gsap.set(list, { clipPath: "inset(0 0 100% 0)" })
    gsap.set(tear, { yPercent: 100, y: () => -list.offsetHeight })

    this._tl = gsap.timeline({
      scrollTrigger: {
        trigger: this._includesEl,
        start: "top 50%",
        end: "top 0%",
        scrub: true,
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })

    this._tl.to(list, { clipPath: "inset(0 0 0% 0)", duration: DURATION, ease: `steps(${stepCount})` }, 0)

    this._tl.to(tear, { y: 0, duration: DURATION, ease: `steps(${stepCount})` }, 0)
  }

  destroy() {
    this._tl?.scrollTrigger?.kill()
    this._tl?.kill()
    this._tl = null

    const targets: Element[] = []
    if (this._listEl) targets.push(this._listEl)
    if (this._tearEl) targets.push(this._tearEl)
    if (targets.length) gsap.killTweensOf(targets)
  }

  resize() {
    // ScrollTrigger.refresh() in HomeRenderer.resize() recomputes positions.
  }
}
