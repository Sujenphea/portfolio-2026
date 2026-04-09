import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

const TEXT_IDLE = "#1c1c1c"
const TEXT_ACTIVE = "#D6453D"

export class BubbleLinkAnim {
  private _el: HTMLElement
  private _path: SVGPathElement | null
  private _text: HTMLElement | null
  private _split: SplitText | null = null
  private _hoverTw: gsap.core.Tween | null = null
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
      this._split = new SplitText(this._text, { type: "chars" })
      gsap.set(this._split.chars, { display: "inline-block" })
    }
    gsap.set(this._el, { y: 20 })

    this._bindHover()
  }

  private _bindHover() {
    if (!this._split) return

    const chars = this._split.chars

    this._el.addEventListener("mouseenter", () => {
      this._hoverTw?.kill()
      this._hoverTw = gsap.to(chars, {
        y: -3,
        color: TEXT_ACTIVE,
        duration: 0.35,
        ease: "power2.out",
        stagger: 0.02,
        overwrite: true,
      })
    })

    this._el.addEventListener("mouseleave", () => {
      this._hoverTw?.kill()
      this._hoverTw = gsap.to(chars, {
        y: 0,
        color: TEXT_IDLE,
        duration: 0.35,
        ease: "power2.out",
        stagger: 0.02,
        overwrite: true,
      })
    })
  }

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
