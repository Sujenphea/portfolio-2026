import gsap from "gsap"
import { SplitText } from "gsap/SplitText"
import type Lenis from "lenis"

gsap.registerPlugin(SplitText)

const ACCENT = "#105446"
const TEXT_IDLE = "#1d1d1d"
const TEXT_ACTIVE = "#105446"

// scroll show/hide tuning (desktop only — mobile keeps the bar pinned)
const PIN_TOP = 80 // px: always-visible top zone, never hides here
const HIDE_DISTANCE = 64 // px: cumulative downward scroll before the bar hides

export class Nav {
  // refs
  private root: HTMLElement
  private lenis: Lenis | null
  private toggle!: HTMLButtonElement
  private panel!: HTMLElement
  private frame!: HTMLElement
  private dot!: HTMLElement
  private topLine!: HTMLElement
  private middleLine!: HTMLElement
  private bottomLine!: HTMLElement
  private mobileLinks: HTMLAnchorElement[] = []
  private desktopLinks: HTMLAnchorElement[] = []
  private desktopLabels: HTMLElement[] = []
  private desktopDots: HTMLElement[] = []
  private mobileLabels: HTMLElement[] = []
  private socialItems: HTMLElement[] = []

  // state
  private isOpen = false
  private hovering = false
  private lastScrollY = 0
  private scrollTicking = false
  private downAccum = 0 // accumulated downward scroll since the last upward move
  private barHidden = false // current visibility — guards against redundant tweens

  // timelines (built once at init, reusable)
  private hoverTl!: gsap.core.Timeline
  private toggleTl!: gsap.core.Timeline

  // currently-playing menu tween (open or close); replaced on every click
  private activeMenuTl: gsap.core.Timeline | null = null
  private mobileSplits: SplitText[] = []
  private mobileChars: Element[] = []
  private desktopSplits: SplitText[] = []

  // per-desktop-link hover state (parallel arrays, indexed by link)
  private desktopHoverTweens: (gsap.core.Tween | null)[] = []
  private desktopDotTweens: (gsap.core.Tween | null)[] = []
  private desktopEnterHandlers: (() => void)[] = []
  private desktopLeaveHandlers: (() => void)[] = []

  // media query — xl breakpoint (1024px): below this the hamburger is the nav.
  // gates both the menu auto-close and the desktop-only scroll auto-hide.
  private desktopMql!: MediaQueryList

  // bound handlers (so they can be removed)
  private boundOnScroll = this.onScrollEvent.bind(this)
  private boundOnKeydown = this.onKeydown.bind(this)
  private boundOnToggleClick = this.onToggleClick.bind(this)
  private boundOnMqlChange = this.onMqlChange.bind(this)
  private boundOnMobileLinkClick = this.closeMenu.bind(this)
  private boundOnToggleEnter = this.onToggleEnter.bind(this)
  private boundOnToggleLeave = this.onToggleLeave.bind(this)

  /* ------------------------------- init helpers ------------------------------ */

  private queryElements(): void {
    const nav = this.root
    this.toggle = nav.querySelector("[data-main-nav-toggle]") as HTMLButtonElement
    this.panel = nav.querySelector("[data-mobile-nav-panel]") as HTMLElement
    this.frame = nav.querySelector("[data-mobile-nav-frame]") as HTMLElement
    this.dot = nav.querySelector("[data-main-nav-toggle-dot]") as HTMLElement
    this.topLine = nav.querySelector('[data-main-nav-toggle-line="top"]') as HTMLElement
    this.middleLine = nav.querySelector('[data-main-nav-toggle-line="middle"]') as HTMLElement
    this.bottomLine = nav.querySelector('[data-main-nav-toggle-line="bottom"]') as HTMLElement

    this.mobileLinks = Array.from(nav.querySelectorAll("[data-main-nav-mobile-item]")) as HTMLAnchorElement[]
    this.mobileLabels = Array.from(nav.querySelectorAll("[data-main-nav-mobile-label]")) as HTMLElement[]
    this.socialItems = Array.from(nav.querySelectorAll("[data-mobile-nav-social-item]")) as HTMLElement[]

    this.desktopLinks = Array.from(nav.querySelectorAll("[data-main-nav-item]")) as HTMLAnchorElement[]
    this.desktopLabels = Array.from(nav.querySelectorAll("[data-main-nav-label]")) as HTMLElement[]
    this.desktopDots = Array.from(nav.querySelectorAll("[data-main-nav-dot]")) as HTMLElement[]
  }

  private initSplits(): void {
    this.mobileSplits = this.mobileLabels.map((label) => new SplitText(label, { type: "words,chars" }))
    this.mobileChars = this.mobileSplits.flatMap((s) => s.chars)

    this.desktopSplits = this.desktopLabels.map((label) => new SplitText(label, { type: "chars" }))
  }

  private initInitialStates(): void {
    // hamburger anatomy
    gsap.set([this.topLine, this.bottomLine], { transformOrigin: "50% 50%" })
    gsap.set(this.dot, { transformOrigin: "50% 50%", autoAlpha: 0 })

    // mobile menu items
    gsap.set(this.mobileChars, { display: "inline-block", yPercent: 110, autoAlpha: 0 })
    gsap.set(this.socialItems, { yPercent: 30, autoAlpha: 0 })
    gsap.set(this.frame, { autoAlpha: 0 })

    // desktop chars (display only — animation handled per-hover)
    const allDesktopChars = this.desktopSplits.flatMap((s) => s.chars)
    gsap.set(allDesktopChars, { display: "inline-block" })
  }

  private attachListeners(): void {
    // scroll show/hide — driven by Lenis (the app's authoritative scroll position).
    // fall back to native scroll only when Lenis isn't initialised (e.g. unit tests).
    if (this.lenis) this.lenis.on("scroll", this.boundOnScroll)
    else window.addEventListener("scroll", this.boundOnScroll, { passive: true })

    // toggle hover
    this.toggle.addEventListener("mouseenter", this.boundOnToggleEnter)
    this.toggle.addEventListener("mouseleave", this.boundOnToggleLeave)

    // toggle click + menu close paths
    this.toggle.addEventListener("click", this.boundOnToggleClick)
    document.addEventListener("keydown", this.boundOnKeydown)
    this.desktopMql = window.matchMedia("(min-width: 1024px)")
    this.desktopMql.addEventListener("change", this.boundOnMqlChange)
    this.mobileLinks.forEach((link) => link.addEventListener("click", this.boundOnMobileLinkClick))
  }

  /* ----------------------- hamburger hover bounce (closed) ---------------------- */

  private buildHoverTl(): gsap.core.Timeline {
    const tl = gsap.timeline({ paused: true })
    tl.to(this.dot, { autoAlpha: 1, duration: 0.05, ease: "none" }, 0)
      .to(this.dot, { y: -5, scaleX: 0.7, scaleY: 1.4, duration: 0.25, ease: "power2.out" }, 0)
      .to(this.dot, { y: 0, scaleX: 1.3, scaleY: 0.6, duration: 0.25, ease: "power3.in" })
      .to(this.dot, { scaleX: 1, scaleY: 1, duration: 0.15, ease: "elastic.out(1, 0.4)" })
    return tl
  }

  private onToggleEnter(): void {
    this.hovering = true
    this.updateColor()
    if (this.isOpen) return
    this.hoverTl.play()
  }

  private onToggleLeave(): void {
    this.hovering = false
    this.updateColor()
    if (this.isOpen) return
    this.hoverTl.reverse()
  }

  /* ------------------------ hamburger open/close cross morph ----------------------- */

  private buildToggleTl(): gsap.core.Timeline {
    const tl = gsap.timeline({
      paused: true,
      onReverseComplete: () => {
        // if cursor never left during close, resume the hover bounce cleanly from 0
        if (this.hovering) this.hoverTl.play(0)
      },
    })
    tl.to(this.dot, { y: 14, scale: 0.6, duration: 0.2, ease: "power3.in" }, 0)
      .to(this.dot, { autoAlpha: 0, scale: 0, duration: 0.15, ease: "power2.in" }, 0.18)
      .to(this.topLine, { y: 5, rotate: 45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)
      .to(this.middleLine, { autoAlpha: 0, scaleX: 0, duration: 0.15, ease: "power2.in" }, 0.15)
      .to(this.bottomLine, { y: -5, rotate: -45, duration: 0.3, ease: "back.out(1.4)" }, 0.18)
    return tl
  }

  private resetToggle(): void {
    // snap hover back to baseline so the open timeline starts from clean props
    this.hoverTl.pause(0)
  }

  /* -------------------------- mobile menu morph + stagger -------------------------- */
  // each open/close click kills the previous tween and builds a fresh forward-only
  // tween. GSAP captures current values as "from" lazily, so resize and spam are
  // both handled naturally — no cached state to invalidate.

  private pinFrameToButtonRect(): void {
    const btnRect = this.toggle.getBoundingClientRect()
    const r = btnRect.width / 2
    const vw = window.innerWidth
    gsap.set(this.frame, {
      top: btnRect.top,
      right: vw - btnRect.right,
      left: btnRect.left,
      height: btnRect.height,
      borderTopLeftRadius: r,
      borderTopRightRadius: r,
      borderBottomLeftRadius: r,
      borderBottomRightRadius: r,
    })
  }

  private buildOpenTl(): gsap.core.Timeline {
    const panelRect = this.panel.getBoundingClientRect()
    const vw = window.innerWidth

    const tl = gsap.timeline({
      onComplete: () => {
        // hand off to CSS so resize-while-open tracks viewport for free
        gsap.set(this.frame, { clearProps: "top,right,left,width,height" })
        this.activeMenuTl = null
      },
    })

    tl.to(this.frame, { autoAlpha: 1, duration: 0.2, ease: "power3.inOut" }, 0)
    tl.to(
      this.frame,
      {
        top: panelRect.top,
        right: vw - panelRect.right,
        left: panelRect.left,
        height: panelRect.height,
        borderTopLeftRadius: 10,
        borderTopRightRadius: 24,
        borderBottomLeftRadius: 10,
        borderBottomRightRadius: 10,
        duration: 0.6,
        ease: "power3.inOut",
      },
      0
    )

    tl.to(this.mobileChars, { yPercent: 0, autoAlpha: 1, duration: 0.3, ease: "power2.out", stagger: 0.01 }, 0.36)
    tl.to(this.socialItems, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "power2.out", stagger: 0.06 }, 0.56)

    return tl
  }

  private buildCloseTl(): gsap.core.Timeline {
    const btnRect = this.toggle.getBoundingClientRect()
    const vw = window.innerWidth
    const r = btnRect.width / 2

    // pin inline pos to the frame's current visual rect so GSAP's lazy "from" capture
    // matches what the user sees (CSS may currently own layout after a previous open's
    // clearProps). without this, the border-radius "from" would be unknown and the
    // top/right/left/height interpolation could jump on the first frame.
    const currentRect = this.frame.getBoundingClientRect()
    gsap.set(this.frame, {
      top: currentRect.top,
      right: vw - currentRect.right,
      left: currentRect.left,
      height: currentRect.height,
    })

    const tl = gsap.timeline({
      onComplete: () => {
        this.panel.hidden = true
        this.panel.classList.add("pointer-events-none")
        this.activeMenuTl = null
      },
    })

    tl.to(
      this.frame,
      {
        top: btnRect.top,
        right: vw - btnRect.right,
        left: btnRect.left,
        height: btnRect.height,
        borderTopLeftRadius: r,
        borderTopRightRadius: r,
        borderBottomLeftRadius: r,
        borderBottomRightRadius: r,
        autoAlpha: 0,
        duration: 0.3,
        ease: "power2.in",
      },
      0
    )

    tl.to(this.mobileChars, { yPercent: 110, autoAlpha: 0, duration: 0.3, ease: "power2.out", stagger: 0.005 }, 0)
    tl.to(this.socialItems, { yPercent: 30, autoAlpha: 0, duration: 0.3, ease: "power2.out", stagger: 0.03 }, 0)

    return tl
  }

  private buildReducedOpenTl(): gsap.core.Timeline {
    const panelRect = this.panel.getBoundingClientRect()
    const vw = window.innerWidth
    const tl = gsap.timeline()
    tl.set(this.frame, {
      top: panelRect.top,
      right: vw - panelRect.right,
      left: panelRect.left,
      height: panelRect.height,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 24,
      borderBottomLeftRadius: 10,
      borderBottomRightRadius: 10,
      autoAlpha: 1,
    })
    tl.set(this.mobileChars, { yPercent: 0, autoAlpha: 1 })
    tl.set(this.socialItems, { yPercent: 0, autoAlpha: 1 })
    return tl
  }

  private buildReducedCloseTl(): gsap.core.Timeline {
    const tl = gsap.timeline({
      onComplete: () => {
        this.panel.hidden = true
        this.panel.classList.add("pointer-events-none")
        this.activeMenuTl = null
      },
    })
    tl.set(this.frame, { autoAlpha: 0 })
    tl.set(this.mobileChars, { yPercent: 110, autoAlpha: 0 })
    tl.set(this.socialItems, { yPercent: 30, autoAlpha: 0 })
    return tl
  }

  /* -------------------------------- open/close -------------------------------- */

  private openMenu(): void {
    this.isOpen = true
    this.setExpanded(true)
    this.showNav()
    this.resetToggle()
    this.toggleTl.play()

    // if no menu tween is running, we're transitioning from idle (either initial state
    // or after a fully-completed open/close). pin inline to button rect so the open
    // tween's lazy "from" capture is the hamburger position — otherwise it'd read
    // whatever CSS or stale inline says (typically the panel rect → no morph).
    const fromIdle = this.activeMenuTl === null
    this.activeMenuTl?.kill()
    this.panel.hidden = false
    this.panel.classList.remove("pointer-events-none")

    if (fromIdle) this.pinFrameToButtonRect()

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    this.activeMenuTl = reduced ? this.buildReducedOpenTl() : this.buildOpenTl()
  }

  private closeMenu(): void {
    this.isOpen = false
    this.setExpanded(false)
    this.toggleTl.reverse()

    this.activeMenuTl?.kill()

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    this.activeMenuTl = reduced ? this.buildReducedCloseTl() : this.buildCloseTl()
  }

  /* --------------------------- color (reactive) --------------------------- */

  private updateColor(): void {
    const active = this.isOpen || this.hovering
    gsap.to(this.toggle, {
      color: active ? ACCENT : "",
      duration: 0.25,
      ease: "power2.out",
      overwrite: true,
      clearProps: active ? "" : "color",
    })
  }

  /* ----------------------------- scroll show/hide ----------------------------- */
  // mobile (< xl): the hamburger is the only nav entry, so the bar is always shown.
  // desktop (>= xl): smart auto-hide — pinned top zone, hide only after deliberate
  // downward scroll, reveal eagerly on any upward intent.

  private reducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
  }

  private showNav(): void {
    if (!this.barHidden) return
    this.barHidden = false
    gsap.to(this.root, {
      y: 0,
      autoAlpha: 1,
      duration: this.reducedMotion() ? 0 : 0.35,
      ease: "power2.out",
      overwrite: true,
    })
  }

  private hideNav(): void {
    // never hide while open, already hidden, or on mobile (toggle must stay reachable)
    if (this.isOpen || this.barHidden || !this.desktopMql.matches) return
    this.barHidden = true
    gsap.to(this.root, {
      y: -20,
      autoAlpha: 0,
      duration: this.reducedMotion() ? 0 : 0.3,
      ease: "power2.out",
      overwrite: true,
    })
  }

  private scrollY(): number {
    return this.lenis?.scroll ?? window.scrollY
  }

  private onScrollEvent(): void {
    if (this.scrollTicking) return
    this.scrollTicking = true
    requestAnimationFrame(() => {
      this.scrollTicking = false
      this.applyScroll(this.scrollY())
    })
  }

  // pure visibility decision for a given scroll position (kept separate so it's unit-testable)
  private applyScroll(y: number): void {
    const delta = y - this.lastScrollY
    this.lastScrollY = y

    // top zone is always visible
    if (y <= PIN_TOP) {
      this.downAccum = 0
      this.showNav()
      return
    }

    // eager reveal on any upward intent; hide only after accumulated downward intent
    if (delta < 0) {
      this.downAccum = 0
      this.showNav()
    } else if (delta > 0) {
      this.downAccum += delta
      if (this.downAccum > HIDE_DISTANCE) this.hideNav()
    }
  }

  /* ----------------------------- desktop link hovers ----------------------------- */

  private initDesktopHovers(): void {
    this.desktopLinks.forEach((link, i) => {
      const split = this.desktopSplits[i]
      const dotEl = this.desktopDots[i] ?? null
      if (!split) return

      const animate = (active: boolean) => {
        this.desktopHoverTweens[i]?.kill()
        this.desktopHoverTweens[i] = gsap.to(split.chars, {
          y: active ? -4 : 0,
          color: active ? TEXT_ACTIVE : TEXT_IDLE,
          duration: 0.35,
          ease: "power2.out",
          stagger: 0.015,
          overwrite: true,
        })

        if (dotEl) {
          this.desktopDotTweens[i]?.kill()
          this.desktopDotTweens[i] = gsap.to(dotEl, {
            y: active ? 12 : 0,
            opacity: active ? 1 : 0,
            duration: active ? 0.35 : 0.25,
            ease: active ? "power3.out" : "power2.in",
            overwrite: true,
          })
        }
      }

      const enter = () => animate(true)
      const leave = () => animate(false)
      this.desktopEnterHandlers[i] = enter
      this.desktopLeaveHandlers[i] = leave

      link.addEventListener("mouseenter", enter)
      link.addEventListener("mouseleave", leave)
    })
  }

  /* --------------------------------- a11y --------------------------------- */

  private setExpanded(open: boolean): void {
    this.toggle.setAttribute("aria-expanded", String(open))
    this.toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu")
    this.updateColor()
  }

  /* -------------------------------- handlers -------------------------------- */

  private onToggleClick(): void {
    if (this.isOpen) this.closeMenu()
    else this.openMenu()
  }

  private onKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape" && this.isOpen) this.closeMenu()
  }

  private onMqlChange(e: MediaQueryListEvent): void {
    if (e.matches && this.isOpen) this.closeMenu()
    // crossing the xl breakpoint: reveal the bar so a faded-out desktop nav never
    // strands the hamburger on mobile, and desktop resumes auto-hide from a clean state
    this.downAccum = 0
    this.showNav()
  }

  /* ----------------------------- public surface ----------------------------- */
  constructor(root: HTMLElement, lenis?: Lenis | null) {
    this.root = root
    this.lenis = lenis ?? null
  }

  init(): void {
    this.queryElements()
    this.initSplits()
    this.initInitialStates()
    this.hoverTl = this.buildHoverTl()
    this.toggleTl = this.buildToggleTl()
    this.attachListeners()
    this.initDesktopHovers()
  }

  resize(): void {
    // no-op for the menu: CSS owns the open-state layout via the frame's classes,
    // and each new open/close click reads fresh rects and builds a fresh tween.
    // hoverTl / toggleTl don't depend on viewport either.
  }

  destroy(): void {
    // timelines
    this.hoverTl?.kill()
    this.toggleTl?.kill()
    this.activeMenuTl?.kill()

    // any tweens still in flight on managed targets
    gsap.killTweensOf([
      this.toggle,
      this.frame,
      this.dot,
      this.topLine,
      this.middleLine,
      this.bottomLine,
      this.root,
      ...this.mobileChars,
      ...this.socialItems,
      ...this.desktopLabels,
      ...this.desktopDots,
    ])

    // revert all SplitText (restores original markup)
    this.mobileSplits.forEach((s) => s.revert())
    this.desktopSplits.forEach((s) => s.revert())

    // listeners
    this.lenis?.off("scroll", this.boundOnScroll)
    window.removeEventListener("scroll", this.boundOnScroll)
    document.removeEventListener("keydown", this.boundOnKeydown)
    this.desktopMql?.removeEventListener("change", this.boundOnMqlChange)
    this.toggle?.removeEventListener("click", this.boundOnToggleClick)
    this.toggle?.removeEventListener("mouseenter", this.boundOnToggleEnter)
    this.toggle?.removeEventListener("mouseleave", this.boundOnToggleLeave)
    this.mobileLinks.forEach((l) => l.removeEventListener("click", this.boundOnMobileLinkClick))
    this.desktopLinks.forEach((link, i) => {
      const enter = this.desktopEnterHandlers[i]
      const leave = this.desktopLeaveHandlers[i]
      if (enter) link.removeEventListener("mouseenter", enter)
      if (leave) link.removeEventListener("mouseleave", leave)
    })
  }
}
