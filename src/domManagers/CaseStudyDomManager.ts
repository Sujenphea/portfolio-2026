import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { Properties } from "../utils/properties"
import { initProgressNav } from "../components/ProgressNav"
import { BaseDomManager } from "./BaseDomManager"
import { prefersReducedMotion } from "../utils/motion"

gsap.registerPlugin(ScrollTrigger, SplitText)

export class CaseStudyDomManager extends BaseDomManager {
  private _tl: gsap.core.Timeline | null = null
  private _splits: SplitText[] = []
  private _mm: gsap.MatchMedia | null = null

  init(): void {
    this._mm = gsap.matchMedia()

    this._mm.add("(prefers-reduced-motion: no-preference)", () => {
      const scroller = Properties.lenis?.options?.wrapper || undefined

      // hero image + title
      const heroImage = this.root.querySelector<HTMLElement>("[data-hero-image]")
      const heroTitleInner = this.root.querySelector<HTMLElement>("[data-hero-title-inner]")
      const heroTitleOuter = this.root.querySelector<HTMLElement>("[data-hero-title-outer]")

      if (heroImage) gsap.set(heroImage, { opacity: 0, scale: 1.05 })
      if (heroTitleInner) gsap.set(heroTitleInner, { opacity: 0, y: 30 })
      if (heroTitleOuter) gsap.set(heroTitleOuter, { opacity: 0, y: 30 })

      // meta items
      const metaItems = this.root.querySelectorAll("[data-meta-item]")
      gsap.set(metaItems, { opacity: 0 })

      // description
      const descEl = this.root.querySelector<HTMLElement>("[data-description]")
      if (descEl) {
        const split = new SplitText(descEl, { type: "lines", autoSplit: true })
        this._splits.push(split)
        gsap.set(split.lines, { yPercent: 40, opacity: 0 })

        ScrollTrigger.create({
          trigger: descEl,
          start: "top 85%",
          scroller,
          onEnter: () => {
            gsap.to(split.lines, { yPercent: 0, opacity: 1, duration: 0.8, ease: "power3.out", stagger: 0.1 })
          },
          once: true,
        })
      }

      // headings
      this.root.querySelectorAll("[data-heading]").forEach((heading) => {
        const split = new SplitText(heading, { type: "lines", autoSplit: true })
        this._splits.push(split)
        gsap.set(split.lines, { yPercent: 40, opacity: 0 })

        ScrollTrigger.create({
          trigger: heading,
          start: "top 85%",
          scroller,
          onEnter: () => {
            gsap.to(split.lines, { yPercent: 0, opacity: 1, duration: 0.8, ease: "power3.out", stagger: 0.1 })
          },
          once: true,
        })
      })

      // split lines
      this.root.querySelectorAll("[data-split-lines]").forEach((el) => {
        const split = new SplitText(el, { type: "lines", autoSplit: true })
        this._splits.push(split)
        gsap.set(split.lines, { yPercent: 30, opacity: 0 })

        ScrollTrigger.create({
          trigger: el,
          start: "top 90%",
          scroller,
          onEnter: () => {
            gsap.to(split.lines, { yPercent: 0, opacity: 1, duration: 0.6, ease: "power3.out", stagger: 0.08 })
          },
          once: true,
        })
      })

      // fade-up elements
      this.root.querySelectorAll("[data-fade-up]").forEach((item) => {
        gsap.set(item, { opacity: 0, y: 30 })

        ScrollTrigger.create({
          trigger: item,
          start: "top 90%",
          scroller,
          onEnter: () => {
            const delay = parseFloat((item as HTMLElement).dataset.fadeUp || "0")
            gsap.to(item, { opacity: 1, y: 0, duration: 0.6, delay, ease: "power3.out" })
          },
          once: true,
        })
      })

      // perf statement
      const perfEl = this.root.querySelector<HTMLElement>("[data-perf-statement]")
      if (perfEl) {
        const split = new SplitText(perfEl, { type: "lines", autoSplit: true })
        this._splits.push(split)
        gsap.set(split.lines, { yPercent: 40, opacity: 0 })

        ScrollTrigger.create({
          trigger: perfEl,
          start: "top 80%",
          scroller,
          onEnter: () => {
            gsap.to(split.lines, { yPercent: 0, opacity: 1, duration: 1, ease: "power3.out", stagger: 0.1 })
          },
          once: true,
        })
      }

      // results count-up
      this.root.querySelectorAll("[data-result]").forEach((item) => {
        const numEl = item.querySelector<HTMLElement>("[data-result-number]")
        if (!numEl) return

        const target = parseInt(numEl.textContent || "0")
        gsap.set(item, { opacity: 0, y: 20 })

        ScrollTrigger.create({
          trigger: item,
          start: "top 90%",
          scroller,
          onEnter: () => {
            const delay = parseFloat((item as HTMLElement).dataset.result || "0")
            gsap.to(item, { opacity: 1, y: 0, duration: 0.6, delay, ease: "power3.out" })
            gsap.fromTo(
              { val: 0 },
              {
                val: target,
                duration: 1.2,
                delay: delay + 0.2,
                ease: "power2.out",
                onUpdate() {
                  numEl.textContent = Math.round(this.targets()[0].val).toString()
                },
              }
            )
          },
          once: true,
        })
      })

      // learned items
      this.root.querySelectorAll("[data-learned]").forEach((item, i) => {
        gsap.set(item, { opacity: 0, y: 20 })

        ScrollTrigger.create({
          trigger: item,
          start: "top 90%",
          scroller,
          onEnter: () => {
            gsap.to(item, { opacity: 1, y: 0, duration: 0.6, delay: i * 0.1, ease: "power3.out" })
          },
          once: true,
        })
      })

      return () => {
        this._splits.forEach((s) => s.revert())
        this._splits = []
      }
    })

    this._mm.add("(prefers-reduced-motion: reduce)", () => {
      const scroller = Properties.lenis?.options?.wrapper || undefined
      // land everything in place; opacity-only fade on scroll-enter (numbers
      // already show their final value, so no count-up under reduced motion)
      const revealEls = Array.from(
        this.root.querySelectorAll<HTMLElement>(
          "[data-hero-image],[data-hero-title-inner],[data-hero-title-outer],[data-meta-item],[data-description],[data-heading],[data-split-lines],[data-fade-up],[data-perf-statement],[data-result],[data-learned]"
        )
      )
      revealEls.forEach((el) => {
        gsap.set(el, { autoAlpha: 0, clearProps: "transform,scale" })
        ScrollTrigger.create({
          trigger: el,
          start: "top 90%",
          scroller,
          once: true,
          onEnter: () => gsap.to(el, { autoAlpha: 1, duration: 0.4, ease: "power2.out" }),
        })
      })
    })

    // progress nav (not motion - always wired)
    initProgressNav()
  }

  transitionIn(): void {
    const heroImage = this.root.querySelector<HTMLElement>("[data-hero-image]")
    const heroTitleInner = this.root.querySelector<HTMLElement>("[data-hero-title-inner]")
    const heroTitleOuter = this.root.querySelector<HTMLElement>("[data-hero-title-outer]")
    const metaItems = this.root.querySelectorAll("[data-meta-item]")

    // reduced motion: land the above-the-fold hero visible immediately
    if (prefersReducedMotion()) {
      gsap.set([heroImage, heroTitleInner, heroTitleOuter].filter(Boolean), {
        clearProps: "transform,scale",
        autoAlpha: 1,
      })
      gsap.set(metaItems, { autoAlpha: 1 })
      return
    }

    this._tl?.kill()
    this._tl = gsap.timeline({ defaults: { ease: "power3.out" } })

    if (heroImage) this._tl.to(heroImage, { opacity: 1, scale: 1, duration: 1.4 }, 0.2)
    if (heroTitleInner) this._tl.to(heroTitleInner, { opacity: 1, y: 0, duration: 1, delay: 0.4 }, 0.2)
    if (heroTitleOuter) this._tl.to(heroTitleOuter, { opacity: 1, y: 0, duration: 1, delay: 0.4 }, 0.2)

    if (metaItems.length) {
      this._tl.to(metaItems, { opacity: 1, duration: 0.8, stagger: 0.1 }, 0.6)
    }
  }

  destroy(): void {
    this._tl?.kill()
    this._mm?.revert()
    this._mm = null
    this._splits.forEach((s) => s.revert())
    this._splits = []
    ScrollTrigger.getAll().forEach((t) => t.kill())
  }
}
