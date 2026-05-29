import gsap from "gsap"

const ACCENT = "#105446"

type ToggleElements = {
  toggle: HTMLButtonElement
  dot: HTMLElement
  lines: HTMLElement
  topLine: HTMLElement
  middleLine: HTMLElement
  bottomLine: HTMLElement
}

export function initNavToggle(els: ToggleElements, isOpenFn: () => boolean) {
  const { toggle, dot, topLine, middleLine, bottomLine } = els
  let hovering = false

  /* ---------------------------------- init ---------------------------------- */
  gsap.set([topLine, bottomLine], { transformOrigin: "50% 50%" })
  gsap.set(dot, { transformOrigin: "50% 50%", autoAlpha: 0 })

  /* --------------------- hover bounce (closed state only) -------------------- */
  const hoverTl = gsap.timeline({ paused: true })
  hoverTl
    .to(dot, { autoAlpha: 1, duration: 0.05, ease: "none" }, 0)
    .to(dot, { y: -5, scaleX: 0.7, scaleY: 1.4, duration: 0.25, ease: "power2.out" }, 0)
    .to(dot, { y: 0, scaleX: 1.3, scaleY: 0.6, duration: 0.25, ease: "power3.in" })
    .to(dot, { scaleX: 1, scaleY: 1, duration: 0.15, ease: "elastic.out(1, 0.4)" })

  /* ----------------------- open / close (cross morph) ----------------------- */
  const toggleTl = gsap.timeline({
    paused: true,
    onReverseComplete: () => {
      // if cursor never left during close, resume the hover bounce cleanly from 0
      if (hovering) hoverTl.play(0)
    },
  })
  toggleTl
    .to(dot, { y: 14, scale: 0.6, duration: 0.2, ease: "power3.in" }, 0)
    .to(dot, { autoAlpha: 0, scale: 0, duration: 0.15, ease: "power2.in" }, 0.18)
    .to(topLine, { y: 5, rotate: 45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)
    .to(middleLine, { autoAlpha: 0, scaleX: 0, duration: 0.15, ease: "power2.in" }, 0.15)
    .to(bottomLine, { y: -5, rotate: -45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)

  /* ------------------ color: single reactive overwriting tween ----------------- */
  const updateColor = () => {
    const active = isOpenFn() || hovering
    gsap.to(toggle, {
      color: active ? ACCENT : "",
      duration: 0.25,
      ease: "power2.out",
      overwrite: true,
      clearProps: active ? "" : "color",
    })
  }

  /* --------------------------------- events --------------------------------- */
  toggle.addEventListener("mouseenter", () => {
    hovering = true
    updateColor()
    if (isOpenFn()) return
    hoverTl.play()
  })

  toggle.addEventListener("mouseleave", () => {
    hovering = false
    updateColor()
    if (isOpenFn()) return
    hoverTl.reverse()
  })

  /* ------------------------------ public api ------------------------------- */
  const setExpanded = (open: boolean) => {
    toggle.setAttribute("aria-expanded", String(open))
    toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu")
    updateColor()
  }

  const resetToggle = () => {
    // snap hover back to baseline so the open timeline starts from clean props
    hoverTl.pause(0)
  }

  return { resetToggle, setExpanded, toggleTl }
}
