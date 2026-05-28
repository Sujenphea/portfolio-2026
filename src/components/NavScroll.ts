import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

const TEXT_IDLE = "#1d1d1d"
const TEXT_ACTIVE = "#105446"

export function initNavScroll(nav: HTMLElement, isOpenFn: () => boolean) {
  let lastScrollY = window.scrollY
  let ticking = false

  const show = () => {
    gsap.to(nav, { y: 0, autoAlpha: 1, duration: 0.35, ease: "power2.out", overwrite: true })
  }

  const hide = () => {
    if (isOpenFn()) return
    gsap.to(nav, { y: -20, autoAlpha: 0, duration: 0.3, ease: "power2.out", overwrite: true })
  }

  const onScroll = () => {
    ticking = false
    const y = window.scrollY
    const delta = y - lastScrollY

    if (y <= 8 || delta < -6) show()
    else if (delta > 6) hide()

    lastScrollY = y
  }

  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(onScroll)
    },
    { passive: true }
  )

  return { show, hide }
}

export function initDesktopLinkHovers(nav: HTMLElement) {
  const links = Array.from(nav.querySelectorAll("[data-main-nav-item]")) as HTMLAnchorElement[]
  const labels = Array.from(nav.querySelectorAll("[data-main-nav-label]")) as HTMLElement[]

  const splits = labels.map((label) => new SplitText(label, { type: "chars" }))
  const allChars = splits.flatMap((s) => s.chars)

  gsap.set(allChars, { display: "inline-block" })

  const dots = Array.from(nav.querySelectorAll("[data-main-nav-dot]")) as HTMLElement[]

  links.forEach((link, i) => {
    const split = splits[i]
    const dot = dots[i]
    if (!split) return

    let tw: gsap.core.Tween | null = null
    let dotTw: gsap.core.Tween | null = null

    const animate = (active: boolean) => {
      tw?.kill()
      tw = gsap.to(split.chars, {
        y: active ? -4 : 0,
        color: active ? TEXT_ACTIVE : TEXT_IDLE,
        duration: 0.35,
        ease: "power2.out",
        stagger: 0.015,
        overwrite: true,
      })

      if (dot) {
        dotTw?.kill()
        dotTw = gsap.to(dot, {
          y: active ? 12 : 0,
          opacity: active ? 1 : 0,
          duration: active ? 0.35 : 0.25,
          ease: active ? "power3.out" : "power2.in",
          overwrite: true,
        })
      }
    }

    link.addEventListener("mouseenter", () => animate(true))
    link.addEventListener("mouseleave", () => animate(false))
  })
}
