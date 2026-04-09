import gsap from "gsap"

const ACCENT = "#D6453D"

type ToggleElements = {
  toggle: HTMLButtonElement
  dot: HTMLElement
  lines: HTMLElement
  topLine: HTMLElement
  middleLine: HTMLElement
  bottomLine: HTMLElement
}

export function initNavToggle(els: ToggleElements, isOpenFn: () => boolean) {
  const { toggle, dot, lines, topLine, middleLine, bottomLine } = els
  let hoverTl: gsap.core.Timeline | null = null

  /* ---------------------------------- init ---------------------------------- */
  gsap.set([topLine, bottomLine], { transformOrigin: "50% 50%" })
  gsap.set(dot, { transformOrigin: "50% 50%" })
  gsap.set(lines, { y: 4 })

  /* --------------------------------- hover --------------------------------- */
  const killHover = () => {
    hoverTl?.kill()
    hoverTl = null
  }

  const resetToggle = () => {
    killHover()
    gsap.set(dot, { y: 0, scaleX: 1, scaleY: 1 })
    gsap.set([topLine, middleLine, bottomLine], { y: 0 })
  }

  toggle.addEventListener("mouseenter", () => {
    if (isOpenFn()) {
      // cross state: color pulse
      killHover()
      hoverTl = gsap.timeline({})
      hoverTl
        .to(toggle, { color: "rgba(63, 59, 55, 1)", duration: 0.3, ease: "power2.out" })
        .to(toggle, { color: ACCENT, duration: 0.3, ease: "power2.out" })
      return
    }

    killHover()
    hoverTl = gsap.timeline({})
    hoverTl
      .to(dot, { y: -5, scaleX: 0.7, scaleY: 1.4, duration: 0.25, ease: "power2.out" })
      .to(dot, { y: 0, scaleX: 1.3, scaleY: 0.6, duration: 0.25, ease: "power3.in" })
      .to(dot, { scaleX: 1, scaleY: 1, duration: 0.15, ease: "elastic.out(1, 0.4)" })
      .to(dot, { duration: 0.15 })

    gsap.to(toggle, { color: ACCENT, duration: 0.25 })
  })

  toggle.addEventListener("mouseleave", () => {
    if (isOpenFn()) {
      killHover()
      gsap.to(toggle, { color: ACCENT, duration: 0.2 })
      return
    }

    killHover()
    gsap.to(dot, { y: 0, scaleX: 1, scaleY: 1, duration: 0.3, ease: "power2.out" })
    gsap.to(topLine, { y: 0, duration: 0.3, ease: "power2.out" })
    gsap.to(middleLine, { y: 0, duration: 0.3, ease: "power2.out" })
    gsap.to(bottomLine, { y: 0, duration: 0.3, ease: "power2.out" })
    gsap.to(toggle, { borderColor: "", color: "", duration: 0.25, clearProps: "borderColor,color" })
  })

  /* ------------------------------- a11y -------------------------------- */
  const setExpanded = (open: boolean) => {
    toggle.setAttribute("aria-expanded", String(open))
    toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu")
  }

  return { resetToggle, setExpanded }
}

export function buildToggleTimeline(els: ToggleElements) {
  const { dot, lines, topLine, middleLine, bottomLine, toggle } = els

  const tl = gsap.timeline({ paused: true })

  tl
    // dot drops with gravity, fades on impact
    .to(dot, { y: 14, scale: 0.6, duration: 0.2, ease: "power3.in" }, 0)
    .to(dot, { autoAlpha: 0, scale: 0, duration: 0.15, ease: "power2.in" }, 0.18)
    // lines morph into cross on impact
    .to(topLine, { y: 5, rotate: 45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)
    .to(middleLine, { autoAlpha: 0, scaleX: 0, duration: 0.15, ease: "power2.in" }, 0.15)
    .to(bottomLine, { y: -5, rotate: -45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)
    .to(lines, { y: 0, duration: 0.2, ease: "power1.inOut" }, 0.1)
    // color
    .to(toggle, { color: ACCENT, duration: 0.25 }, 0.1)

  return tl
}
