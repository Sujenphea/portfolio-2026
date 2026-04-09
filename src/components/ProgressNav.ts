import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Properties } from "../utils/properties"

gsap.registerPlugin(ScrollTrigger)

export function initProgressNav() {
  const nav = document.querySelector("[data-progress-nav]") as HTMLElement
  const labels = document.querySelector("[data-progress-labels]") as HTMLElement
  if (!nav || !labels) return

  const scroller = Properties.lenis?.options?.wrapper || undefined

  // Collect section IDs from the segments already in the DOM
  const segments = document.querySelectorAll("[data-progress-segment]")
  const sectionIds: string[] = []
  segments.forEach((seg) => {
    const id = (seg as HTMLElement).dataset.section
    if (id) sectionIds.push(id)
  })

  // Hover: show/hide labels on the entire nav (covers track + labels panel)
  nav.addEventListener("mouseenter", () => {
    labels.style.opacity = "1"
    labels.style.pointerEvents = "auto"
  })
  nav.addEventListener("mouseleave", () => {
    labels.style.opacity = "0"
    labels.style.pointerEvents = "none"
  })

  // Click: smooth scroll to section via Lenis
  document.querySelectorAll("[data-progress-link]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = (btn as HTMLElement).dataset.progressLink
      const target = document.getElementById(id || "")
      if (target && Properties.lenis) {
        Properties.lenis.scrollTo(target, { offset: -40 })
      }
    })
  })

  // Scroll: update each segment fill with lerp for smoothness
  const lerp = 0.08
  const fillState = new Map<string, { current: number; target: number }>()

  sectionIds.forEach((id, i) => {
    const section = document.getElementById(id)
    const segment = document.querySelector(`[data-progress-segment][data-section="${id}"]`)
    const fill = segment?.querySelector("[data-progress-fill]") as HTMLElement
    const link = document.querySelector(`[data-progress-link="${id}"]`) as HTMLElement
    if (!section || !fill) return

    fillState.set(id, { current: 0, target: 0 })

    const isLast = i === sectionIds.length - 1

    ScrollTrigger.create({
      trigger: section,
      start: "top bottom",
      end: isLast ? "bottom bottom" : "bottom top",
      scroller,
      onUpdate: (self) => {
        const state = fillState.get(id)!
        state.target = Math.min(100, Math.max(0, self.progress * 100))

        if (link) {
          if (self.isActive && self.progress > 0.1 && self.progress < 0.9) {
            link.style.color = "rgb(28, 28, 28)"
          } else {
            link.style.color = ""
          }
        }
      },
    })
  })

  // RAF loop: lerp all fills toward their targets
  function tick() {
    fillState.forEach((state, id) => {
      state.current += (state.target - state.current) * lerp

      // Snap when close enough
      if (Math.abs(state.target - state.current) < 0.1) {
        state.current = state.target
      }

      const segment = document.querySelector(`[data-progress-segment][data-section="${id}"]`)
      const fill = segment?.querySelector("[data-progress-fill]") as HTMLElement
      if (fill) {
        fill.style.height = `${state.current}%`
      }
    })

    requestAnimationFrame(tick)
  }

  requestAnimationFrame(tick)
}
