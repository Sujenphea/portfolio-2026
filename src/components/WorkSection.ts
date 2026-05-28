import gsap from "gsap"

export class WorkHoverPreview {
  private _section: HTMLElement
  private _sectionInner: HTMLElement | null
  private _positionEl?: HTMLElement
  private _scaleEl?: HTMLElement
  private _trackEl?: HTMLElement
  private _rows: HTMLElement[] = []

  // gsap
  private _xTo?: gsap.QuickToFunc
  private _yTo?: gsap.QuickToFunc

  // variables
  private _visible = false
  private _activeIndex = -1

  /* -------------------------------- functions ------------------------------- */
  private _onPointerMove = (e: PointerEvent) => {
    this._xTo?.(e.clientX)
    this._yTo?.(e.clientY)
  }

  private _trackStep = 0

  private _onRowEnter = (e: PointerEvent) => {
    const target = e.currentTarget as HTMLElement
    const index = Number(target.dataset.workRowIndex)
    if (Number.isNaN(index) || index === this._activeIndex) return

    this._activeIndex = index

    if (!this._visible) {
      this._visible = true
      gsap.set(this._positionEl!, { x: e.clientX, y: e.clientY })
      gsap.set(this._trackEl!, { yPercent: -index * this._trackStep })
      gsap.to(this._scaleEl!, {
        scale: 1,
        opacity: 1,
        duration: 0.4,
        ease: "power2.out",
        overwrite: true,
      })
    } else {
      gsap.to(this._trackEl!, {
        yPercent: -index * this._trackStep,
        duration: 0.4,
        ease: "power3.out",
        overwrite: true,
      })
    }
  }

  private _onSectionLeave = () => {
    if (!this._visible) return
    this._visible = false
    this._activeIndex = -1
    gsap.to(this._scaleEl!, {
      scale: 0,
      opacity: 0,
      duration: 0.35,
      ease: "power2.in",
      overwrite: true,
    })
  }

  /* ---------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
    this._sectionInner = section.querySelector("[data-section-inner]") as HTMLElement | null
  }

  init() {
    const positionEl = this._section.querySelector<HTMLElement>("[data-work-images-position]")
    const scaleEl = this._section.querySelector<HTMLElement>("[data-work-images-scale]")
    const trackEl = this._section.querySelector<HTMLElement>("[data-work-images-track]")
    const rows = Array.from(this._section.querySelectorAll<HTMLElement>("[data-work-row]"))
    if (!positionEl || !scaleEl || !trackEl || rows.length === 0) return

    const supportsHover = window.matchMedia("(hover: hover)").matches
    const isDesktop = window.matchMedia("(min-width: 1024px)").matches
    if (!supportsHover || !isDesktop) return

    this._positionEl = positionEl
    this._scaleEl = scaleEl
    this._trackEl = trackEl
    this._rows = rows
    this._trackStep = trackEl.children.length > 0 ? 100 / trackEl.children.length : 0

    gsap.set(scaleEl, { xPercent: -50, yPercent: -50, scale: 0, opacity: 0 })
    gsap.set(trackEl, { yPercent: 0 })

    this._xTo = gsap.quickTo(positionEl, "x", { duration: 0.3, ease: "power3.out" })
    this._yTo = gsap.quickTo(positionEl, "y", { duration: 0.3, ease: "power3.out" })

    this._sectionInner?.addEventListener("pointermove", this._onPointerMove)
    this._sectionInner?.addEventListener("pointerleave", this._onSectionLeave)
    this._rows.forEach((row) => row.addEventListener("pointerenter", this._onRowEnter))
  }

  destroy() {
    this._sectionInner?.removeEventListener("pointermove", this._onPointerMove)
    this._sectionInner?.removeEventListener("pointerleave", this._onSectionLeave)
    this._rows.forEach((row) => row.removeEventListener("pointerenter", this._onRowEnter))

    const targets = [this._positionEl, this._scaleEl, this._trackEl].filter(Boolean) as HTMLElement[]
    if (targets.length) gsap.killTweensOf(targets)

    this._positionEl = undefined
    this._scaleEl = undefined
    this._trackEl = undefined
    this._rows = []
    this._xTo = undefined
    this._yTo = undefined
    this._visible = false
    this._activeIndex = -1
  }
}
