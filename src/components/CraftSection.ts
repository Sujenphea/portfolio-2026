import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { queryOrNull } from "../utils/utils"

gsap.registerPlugin(ScrollTrigger, SplitText)

type ImageSize = "small" | "medium" | "large"

const PARALLAX_FACTORS: Record<ImageSize, number> = {
  small: 0.25,
  medium: 0.15,
  large: 0,
}

const MOUSE_PARALLAX: Record<ImageSize, number> = {
  small: 20,
  medium: 30,
  large: 60,
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

type ImageEntry = {
  wrapper: HTMLElement
  scrollLayer: HTMLElement
  mouseLayer: HTMLElement
  size: ImageSize
  baseOpacity: number
  factor: number
  mouseAmount: number
  parallaxStart: number
  parallaxEnd: number
  parallaxRange: number
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class CraftSection {
  private _section: HTMLElement
  private _textContainer: HTMLElement | null = null
  private _bodyEl: HTMLElement | null = null
  private _images: ImageEntry[] = []

  private _gridTrigger: ScrollTrigger | null = null
  private _imagesTrigger: ScrollTrigger | null = null
  private _textTrigger: ScrollTrigger | null = null
  private _linesTrigger: ScrollTrigger | null = null
  private _bodySplit: SplitText | null = null
  private _mm: gsap.MatchMedia | null = null

  /* ----------------------------- image setup ------------------------------- */
  private _collectImages() {
    const wrappers = this._section.querySelectorAll<HTMLElement>("[data-craft-image]")
    this._images = []
    wrappers.forEach((wrapper) => {
      const size = (wrapper.dataset.size as ImageSize | undefined) ?? "medium"
      const baseOpacity = Number(wrapper.dataset.baseOpacity ?? "1")
      const scrollLayer = wrapper.querySelector<HTMLElement>(".parallax-scroll")
      const mouseLayer = wrapper.querySelector<HTMLElement>(".parallax-mouse")
      if (!scrollLayer || !mouseLayer) return

      this._images.push({
        wrapper,
        scrollLayer,
        mouseLayer,
        size,
        baseOpacity,
        factor: PARALLAX_FACTORS[size],
        mouseAmount: MOUSE_PARALLAX[size],
        parallaxStart: 0,
        parallaxEnd: 1,
        parallaxRange: 0,
      })

      gsap.set(wrapper, { opacity: baseOpacity })
    })
  }

  /* --------------------------- grid scroll trigger ------------------------- */
  private _setupGridAnimation() {
    const grid = queryOrNull<HTMLElement>("[data-craft-grid]", this._section)
    if (!grid) return

    this._gridTrigger = ScrollTrigger.create({
      trigger: grid,
      start: "top bottom",
      end: "bottom top",
      scrub: true,
      onRefresh: (self) => {
        this._computeImageRanges(self.scroll())
        this._applyImageTransforms(self.scroll())
      },
      onUpdate: (self) => this._applyImageTransforms(self.scroll()),
    })
  }

  private _computeImageRanges(currentScroll: number) {
    const vh = window.innerHeight
    for (const e of this._images) {
      const rect = e.wrapper.getBoundingClientRect()
      const top = rect.top + currentScroll
      const bottom = rect.bottom + currentScroll

      // Parallax: spans from before wrapper enters bottom of viewport to after it leaves the top.
      e.parallaxStart = top - vh * (1 + e.factor)
      e.parallaxEnd = bottom + vh * e.factor - vh * 0.5
      e.parallaxRange = vh * e.factor
    }
  }

  private _applyImageTransforms(scroll: number) {
    for (const e of this._images) {
      if (e.factor > 0) {
        const parallaxSpan = e.parallaxEnd - e.parallaxStart
        const t = parallaxSpan > 0 ? clamp01((scroll - e.parallaxStart) / parallaxSpan) : 0
        const y = lerp(-e.parallaxRange, e.parallaxRange, t)
        e.scrollLayer.style.transform = `translate3d(0, ${y}px, 0)`
      }
    }
  }

  /* --------------------------- images fade in/out -------------------------- */
  private _setupImagesFadeAnimation() {
    const grid = queryOrNull<HTMLElement>("[data-craft-grid]", this._section)
    if (!grid) return

    gsap.set(grid, { opacity: 0 })

    const tl = gsap.timeline()
    tl.fromTo(grid, { opacity: 0 }, { opacity: 1, ease: "none", duration: 0.3 })
      .to(grid, { opacity: 1, ease: "none", duration: 0.4 })
      .to(grid, { opacity: 0, ease: "none", duration: 0.3 })

    this._imagesTrigger = ScrollTrigger.create({
      trigger: this._section,
      start: "top 80%",
      end: "bottom 30%",
      scrub: true,
      animation: tl,
    })
  }

  /* --------------------------- body split animation ------------------------ */
  private _setupBodySplitAnimation() {
    if (!this._bodyEl) return

    this._bodySplit = new SplitText(this._bodyEl, {
      type: "lines",
      linesClass: "split-line",
      mask: "lines",
      aria: "none",
      autoSplit: true,
      onSplit: (split) => {
        const existing = ScrollTrigger.getById("craft-lines-trigger")
        const progress = existing?.progress ?? 0

        gsap.set(split.lines, {
          y: `${lerp(100, 0, progress)}%`,
          opacity: lerp(0, 1, progress),
        })

        return gsap.to(split.lines, {
          y: "0%",
          opacity: 1,
          duration: 0.6,
          stagger: 0.08,
          ease: "power2.out",
          scrollTrigger: {
            id: "craft-lines-trigger",
            trigger: this._section,
            start: "top 20%",
            end: "bottom 20%",
            toggleActions: "play reverse play reverse",
          },
        })
      },
    })

    this._linesTrigger = ScrollTrigger.getById("craft-lines-trigger") ?? null
  }

  /* --------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
  }

  init() {
    this._textContainer = queryOrNull<HTMLElement>("[data-craft-text]", this._section)
    this._bodyEl = queryOrNull<HTMLElement>("[data-craft-body]", this._section)

    this._collectImages()
    if (this._images.length === 0) return

    this._mm = gsap.matchMedia()

    this._mm.add("(prefers-reduced-motion: no-preference)", () => {
      this._setupGridAnimation()
      this._setupImagesFadeAnimation()
      this._setupBodySplitAnimation()
    })

    this._mm.add("(prefers-reduced-motion: reduce)", () => {
      // no parallax, grid fully visible, body lines fade in once (opacity only)
      const grid = queryOrNull<HTMLElement>("[data-craft-grid]", this._section)
      if (grid) gsap.set(grid, { opacity: 1, clearProps: "transform" })

      const bodyEl = this._bodyEl
      if (bodyEl) {
        gsap.set(bodyEl, { autoAlpha: 0 })
        this._linesTrigger = ScrollTrigger.create({
          trigger: this._section,
          start: "top 80%",
          once: true,
          onEnter: () => gsap.to(bodyEl, { autoAlpha: 1, duration: 0.4 }),
        })
      }

      return () => {
        this._bodySplit?.revert()
        this._bodySplit = null
      }
    })
  }

  destroy() {
    this._mm?.revert()
    this._mm = null
    this._gridTrigger?.kill()
    this._imagesTrigger?.kill()
    this._textTrigger?.kill()
    this._linesTrigger?.kill()
    this._gridTrigger = null
    this._imagesTrigger = null
    this._textTrigger = null
    this._linesTrigger = null

    this._bodySplit?.revert()
    this._bodySplit = null

    const tweenTargets: Element[] = []
    if (this._textContainer) tweenTargets.push(this._textContainer)
    for (const e of this._images) {
      tweenTargets.push(e.wrapper, e.scrollLayer, e.mouseLayer)
    }
    if (tweenTargets.length) gsap.killTweensOf(tweenTargets)

    this._images = []
  }

  resize() {
    // Global ScrollTrigger.refresh() in HomeRenderer.resize() recomputes ranges.
  }
}
