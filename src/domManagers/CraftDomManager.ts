import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { BaseDomManager } from "./BaseDomManager"

gsap.registerPlugin(ScrollTrigger, SplitText)

export class CraftDomManager extends BaseDomManager {
  private _tooltipSplit: SplitText | null = null
  private _typewriterTween: gsap.core.Tween | null = null

  init(): void {
    const items = this.root.querySelectorAll<HTMLElement>("[data-craft-item]")

    // hover-to-play videos
    items.forEach((item) => {
      const video = item.querySelector<HTMLVideoElement>("[data-craft-video]")
      if (!video) return

      item.addEventListener("mouseenter", () => video.play().catch(() => {}))
      item.addEventListener("mouseleave", () => {
        video.pause()
        video.currentTime = 0
      })
    })

    // tooltip with typewriter
    const tooltip = this.root.querySelector<HTMLElement>("[data-craft-tooltip]")
    if (tooltip) {
      this._tooltipSplit = new SplitText(tooltip, { type: "chars" })
      gsap.set(this._tooltipSplit.chars, { opacity: 0 })

      items.forEach((item) => {
        item.addEventListener("mouseenter", () => {
          if (!this._tooltipSplit) return
          this._typewriterTween?.kill()
          gsap.set(this._tooltipSplit.chars, { opacity: 0 })
          tooltip.style.opacity = "1"
          tooltip.style.transform = "translateY(0)"
          this._typewriterTween = gsap.to(this._tooltipSplit.chars, {
            opacity: 1,
            duration: 0.15,
            stagger: 0.04,
            ease: "none",
          })
        })

        item.addEventListener("mouseleave", () => {
          this._typewriterTween?.kill()
          this._typewriterTween = null
          if (this._tooltipSplit) {
            gsap.set(this._tooltipSplit.chars, { opacity: 0 })
          }
          tooltip.style.opacity = "0"
          tooltip.style.transform = "translateY(4px)"
        })

        item.addEventListener("mousemove", (e: Event) => {
          const me = e as MouseEvent
          tooltip.style.left = `${me.clientX + 16}px`
          tooltip.style.top = `${me.clientY + 16}px`
        })
      })
    }
  }

  destroy(): void {
    this._typewriterTween?.kill()
    this._tooltipSplit?.revert()
    ScrollTrigger.getAll().forEach((t) => t.kill())
  }
}
