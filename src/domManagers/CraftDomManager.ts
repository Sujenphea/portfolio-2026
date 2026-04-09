import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { Properties } from "../utils/properties"
import { BaseDomManager } from "./BaseDomManager"

gsap.registerPlugin(ScrollTrigger, SplitText)

export class CraftDomManager extends BaseDomManager {
  private _titleSplit: SplitText | null = null
  private _tl: gsap.core.Timeline | null = null

  init(): void {
    const scroller = Properties.lenis?.options?.wrapper || undefined

    // hide items initially for scroll animation
    const items = this.root.querySelectorAll<HTMLElement>("[data-craft-item]")
    gsap.set(items, { opacity: 0, y: 30 })

    // split title
    const title = this.root.querySelector("h1")
    if (title) {
      this._titleSplit = new SplitText(title, { type: "lines", autoSplit: true })
      gsap.set(this._titleSplit.lines, { yPercent: 110 })
    }

    // scroll-triggered fade-in for items
    items.forEach((item, i) => {
      ScrollTrigger.create({
        trigger: item,
        start: "top 90%",
        scroller,
        onEnter: () => {
          gsap.to(item, { opacity: 1, y: 0, duration: 0.6, delay: (i % 3) * 0.08, ease: "power3.out" })
        },
        once: true,
      })
    })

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

    // tooltip
    const tooltip = this.root.querySelector<HTMLElement>("[data-craft-tooltip]")
    if (tooltip) {
      const text = "enter live site"

      items.forEach((item) => {
        item.addEventListener("mouseenter", () => {
          tooltip.style.opacity = "1"
          tooltip.style.transform = "translateY(0)"
          tooltip.textContent = ""
          let i = 0
          const interval = setInterval(() => {
            if (i >= text.length) { clearInterval(interval); return }
            tooltip.textContent += text[i]
            i++
          }, 40)
          ;(item as any)._tooltipInterval = interval
        })

        item.addEventListener("mouseleave", () => {
          clearInterval((item as any)._tooltipInterval)
          tooltip.textContent = ""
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

  transitionIn(): void {
    this._tl?.kill()
    this._tl = gsap.timeline({ defaults: { ease: "power3.out" } })

    if (this._titleSplit) {
      this._tl.to(this._titleSplit.lines, { yPercent: 0, duration: 0.8, stagger: 0.08 }, 0)
    }
  }

  destroy(): void {
    this._tl?.kill()
    this._titleSplit?.revert()
    ScrollTrigger.getAll().forEach((t) => t.kill())
  }
}
