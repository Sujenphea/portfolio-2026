import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import { DefaultRenderer } from "./DefaultRenderer"
import { prefersReducedMotion } from "../../utils/motion"

gsap.registerPlugin(ScrollTrigger, SplitText)

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class CraftRenderer extends DefaultRenderer {
  // loads

  // components

  // scene
  sceneDisposer = new SceneDisposer()

  // animation state
  private _introTl: gsap.core.Timeline | null = null
  private _descSplit: SplitText | null = null

  /* ---------------------------------- scene --------------------------------- */
  buildScene() {
    // post update
    this.resize(Properties.viewportWidth, Properties.viewportHeight)
  }

  enable(): void {
    super.enable()

    Properties.composer.addPass(this.renderPass, 0)
  }

  destroy(): void {
    super.destroy()

    this._introTl?.kill()
    this._introTl = null
    this._descSplit?.revert()
    this._descSplit = null

    Properties.composer.removePass(this.renderPass)
  }

  /* ------------------------------- transition ------------------------------- */
  transitionIn(): Promise<void> {
    gsap.killTweensOf(Properties.routeManager.domContainer)
    gsap.set(Properties.routeManager.domContainer, { autoAlpha: 1 })

    const root = this.element ?? document
    const pageEl = root.querySelector<HTMLElement>(".page") ?? (root as HTMLElement)
    gsap.set(pageEl, { autoAlpha: 1 })

    // craft elements
    const sectionEl = root.querySelector<HTMLElement>("[data-craft-section]")
    const titleEl = root.querySelector<HTMLElement>("[data-craft-title]")
    const countEl = root.querySelector<HTMLElement>("[data-craft-count]")
    const descEl = root.querySelector<HTMLElement>("[data-craft-desc]")
    const itemEls = Array.from(root.querySelectorAll<HTMLElement>("[data-craft-item]"))

    if (!sectionEl) return Promise.resolve()

    // reduced motion: land the craft intro visible, no title/desc/item slide
    if (prefersReducedMotion()) {
      sectionEl.classList.remove("opacity-0")
      gsap.set([sectionEl, titleEl, countEl, descEl].filter(Boolean), {
        clearProps: "transform,rotate",
        autoAlpha: 1,
      })
      gsap.set(itemEls, { clearProps: "transform", autoAlpha: 1 })
      return Promise.resolve()
    }

    this._introTl?.kill()

    // initial states
    sectionEl.classList.remove("opacity-0")
    gsap.set(sectionEl, { autoAlpha: 0 })
    gsap.set([titleEl].filter(Boolean), { yPercent: 110, rotate: 1.5, transformOrigin: "0% 100%" })
    gsap.set([countEl].filter(Boolean), { y: 20, autoAlpha: 0 })

    // split desc into lines
    this._descSplit?.revert()
    this._descSplit = null
    let descLines: Element[] = []
    if (descEl) {
      this._descSplit = new SplitText(descEl, { type: "lines", autoSplit: true })
      descLines = this._descSplit.lines
      gsap.set(descLines, { yPercent: 40, autoAlpha: 0 })
    }

    // items initial state
    gsap.set(itemEls, { opacity: 0, y: 30 })

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onStart: () => {
          resolve()
        },
        onComplete: () => {
          this._introTl = null
        },
      })

      this._introTl = tl

      // reveal container
      tl.to(sectionEl, { autoAlpha: 1, duration: 0.01 }, 0)

      // title
      if (titleEl) tl.to(titleEl, { yPercent: 0, rotate: 0, duration: 1.1 }, 0)
      if (countEl) tl.to(countEl, { y: 0, autoAlpha: 1, duration: 0.8 }, 0.3)
      if (descLines.length) tl.to(descLines, { yPercent: 0, autoAlpha: 1, duration: 0.7, stagger: 0.08 }, 0.5)

      // items - staggered scroll-triggered fade-in
      itemEls.forEach((item, i) => {
        ScrollTrigger.create({
          trigger: item,
          start: "top 90%",
          onEnter: () => {
            gsap.to(item, { opacity: 1, y: 0, duration: 0.6, delay: (i % 3) * 0.08, ease: "power3.out" })
          },
          once: true,
        })
      })
    })
  }

  transitionOut(): Promise<void> {
    const pageContainer = Properties.routeManager.domContainer
    gsap.killTweensOf(pageContainer)

    return new Promise((resolve) => {
      gsap.to(pageContainer, {
        autoAlpha: 0,
        duration: 0.4,
        ease: "power2.in",
        onComplete: resolve,
      })
    })
  }

  resize(width: number, height: number): void {
    super.resize(width, height)

    // refresh Lenis + ScrollTrigger so scrub/trigger positions recalculate
    Properties.lenis?.resize()
    ScrollTrigger.refresh()
  }

  /* --------------------------------- public --------------------------------- */
  constructor(containerId?: string) {
    super(containerId)

    this.setup()
    this.load()

    this.update = this.update.bind(this)
  }
}
