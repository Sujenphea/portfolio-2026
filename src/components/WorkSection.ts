import gsap from "gsap"

export class WorkHoverPreview {
  private _section: HTMLElement
  private _positionEl?: HTMLElement
  private _scaleEl?: HTMLElement
  private _trackEl?: HTMLElement
  private _rows: HTMLElement[] = []
  private _xTo?: gsap.QuickToFunc
  private _yTo?: gsap.QuickToFunc
  private _visible = false
  private _activeIndex = -1

  /* -------------------------------- functions ------------------------------- */
  private _onPointerMove = (e: PointerEvent) => {
    this._xTo?.(e.clientX)
    this._yTo?.(e.clientY)
  }

  private _onRowEnter = (e: PointerEvent) => {
    const target = e.currentTarget as HTMLElement
    const index = Number(target.dataset.workRowIndex)
    if (Number.isNaN(index) || index === this._activeIndex) return

    this._activeIndex = index

    if (!this._visible) {
      this._visible = true
      gsap.set(this._positionEl!, { x: e.clientX, y: e.clientY })
      gsap.set(this._trackEl!, { yPercent: -index * 100 })
      gsap.to(this._scaleEl!, {
        scale: 1,
        opacity: 1,
        duration: 0.4,
        ease: "power2.out",
        overwrite: true,
      })
    } else {
      gsap.to(this._trackEl!, {
        yPercent: -index * 100,
        duration: 0.5,
        ease: "power2.inOut",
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

    gsap.set(scaleEl, { xPercent: -50, yPercent: -50, scale: 0, opacity: 0 })
    gsap.set(trackEl, { yPercent: 0 })

    this._xTo = gsap.quickTo(positionEl, "x", { duration: 0.3, ease: "power3.out" })
    this._yTo = gsap.quickTo(positionEl, "y", { duration: 0.3, ease: "power3.out" })

    this._section.addEventListener("pointermove", this._onPointerMove)
    this._section.addEventListener("pointerleave", this._onSectionLeave)
    this._rows.forEach((row) => row.addEventListener("pointerenter", this._onRowEnter))
  }

  destroy() {
    this._section.removeEventListener("pointermove", this._onPointerMove)
    this._section.removeEventListener("pointerleave", this._onSectionLeave)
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
