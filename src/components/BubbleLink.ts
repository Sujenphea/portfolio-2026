import gsap from "gsap"

export class BubbleLinkAnim {
  private _el: HTMLElement
  private _path: SVGPathElement | null
  private _text: HTMLElement | null
  private _triggered = false

  constructor(el: HTMLElement) {
    this._el = el
    this._path = el.querySelector<SVGPathElement>("[data-bubble-path]")
    this._text = el.querySelector<HTMLElement>("[data-bubble-text]")

    if (this._path) {
      const length = this._path.getTotalLength()
      this._path.style.strokeDasharray = `${length}`
      this._path.style.strokeDashoffset = `${length}`
    }
    if (this._text) {
      gsap.set(this._text, { opacity: 0 })
    }
    gsap.set(this._el, { y: 20 })
  }

  /** Call this when the bubble should animate in. Safe to call multiple times - only fires once. */
  trigger() {
    if (this._triggered || !this._path || !this._text) return
    this._triggered = true

    gsap
      .timeline()
      .to(this._el, { y: 0, duration: 1, ease: "power1.out" })
      .to(this._path, { strokeDashoffset: 0, duration: 1.2, ease: "power2.inOut" }, 0)
      .to(this._text, { opacity: 1, duration: 0.4, ease: "power1.inOut" }, 1)
  }

  get triggered() {
    return this._triggered
  }
}
