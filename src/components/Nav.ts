import gsap from "gsap"
import { SplitText } from "gsap/SplitText"

gsap.registerPlugin(SplitText)

const ACCENT = "#105446"
const TEXT_IDLE = "#1d1d1d"
const TEXT_ACTIVE = "#105446"

export class Nav {
  // refs
  private root: HTMLElement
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

  // timelines (built once at init, reusable)
  private hoverTl!: gsap.core.Timeline
  private toggleTl!: gsap.core.Timeline

  // menu timeline + caches (rebuilt on resize)
  private menuTl: gsap.core.Timeline | null = null
  private mobileSplits: SplitText[] = []
  private mobileChars: Element[] = []
  private desktopSplits: SplitText[] = []

  // per-desktop-link hover state (parallel arrays, indexed by link)
  private desktopHoverTweens: (gsap.core.Tween | null)[] = []
  private desktopDotTweens: (gsap.core.Tween | null)[] = []
  private desktopEnterHandlers: (() => void)[] = []
  private desktopLeaveHandlers: (() => void)[] = []

  // media query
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
    // scroll show/hide
    window.addEventListener("scroll", this.boundOnScroll, { passive: true })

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

  private ensureMenuTl(): gsap.core.Timeline {
    if (this.menuTl) return this.menuTl

    console.log("dbg - build")
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    this.menuTl = reduced ? this.buildReducedMenuTl() : this.buildMenuTl()
    return this.menuTl
  }

  private buildMenuTl(): gsap.core.Timeline {
    // measure panel rect at build time (viewport coords)
    const panelRect = this.panel.getBoundingClientRect()
    console.log("dbg - width , height: ", panelRect.width, panelRect.height, this.panel)

    const tl = gsap.timeline({
      paused: true,
      onStart: () => {
        this.panel.hidden = false
        this.panel.classList.remove("pointer-events-none")
        this.applyFrameStart()
      },
      onReverseComplete: () => {
        this.panel.hidden = true
        this.panel.classList.add("pointer-events-none")
      },
    })

    // autoAlpha snaps on so the frame is visible for the whole morph
    tl.to(this.frame, { autoAlpha: 1, duration: 0.1, ease: "none" }, 0)

    // frame morph: viewport-coord position + size + per-corner radii
    tl.to(
      this.frame,
      {
        top: panelRect.top,
        left: panelRect.left,
        width: panelRect.width,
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

    // nav link chars stagger in once frame is ~60% morphed
    tl.to(this.mobileChars, { yPercent: 0, autoAlpha: 1, duration: 0.3, ease: "power2.out", stagger: 0.01 }, 0.36)

    // socials slide-up ~0.2s after nav chars start
    tl.to(this.socialItems, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "power2.out", stagger: 0.06 }, 0.56)

    return tl
  }

  private buildReducedMenuTl(): gsap.core.Timeline {
    const tl = gsap.timeline({
      paused: true,
      onStart: () => {
        this.panel.hidden = false
        this.panel.classList.remove("pointer-events-none")
        // frame snaps to final state, no morph (viewport coords)
        const panelRect = this.panel.getBoundingClientRect()
        gsap.set(this.frame, {
          top: panelRect.top,
          left: panelRect.left,
          width: panelRect.width,
          height: panelRect.height,
          borderTopLeftRadius: 10,
          borderTopRightRadius: 24,
          borderBottomLeftRadius: 10,
          borderBottomRightRadius: 10,
          autoAlpha: 1,
        })
        // snap items into place so the autoAlpha fade isn't fading hidden offset content
        gsap.set(this.mobileChars, { yPercent: 0 })
        gsap.set(this.socialItems, { yPercent: 0 })
      },
      onReverseComplete: () => {
        this.panel.hidden = true
        this.panel.classList.add("pointer-events-none")
      },
    })

    tl.to([this.mobileChars, this.socialItems].flat(), { autoAlpha: 1, duration: 0.2, ease: "none" }, 0)
    return tl
  }

  private applyFrameStart(): void {
    const btnRect = this.toggle.getBoundingClientRect()
    // frame is position: fixed, so coords are already viewport-relative
    gsap.set(this.frame, {
      top: btnRect.top,
      left: btnRect.left,
      width: btnRect.width,
      height: btnRect.height,
      borderTopLeftRadius: btnRect.width / 2,
      borderTopRightRadius: btnRect.width / 2,
      borderBottomLeftRadius: btnRect.width / 2,
      borderBottomRightRadius: btnRect.width / 2,
      autoAlpha: 0,
    })
  }

  /* -------------------------------- open/close -------------------------------- */

  private openMenu(): void {
    this.isOpen = true
    this.setExpanded(true)
    this.showNav()
    this.resetToggle()
    this.toggleTl.play()
    this.ensureMenuTl().play()
  }

  private closeMenu(): void {
    this.isOpen = false
    this.setExpanded(false)
    this.toggleTl.reverse()
    this.menuTl?.reverse()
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

  private showNav(): void {
    gsap.to(this.root, { y: 0, autoAlpha: 1, duration: 0.35, ease: "power2.out", overwrite: true })
  }

  private hideNav(): void {
    if (this.isOpen) return
    gsap.to(this.root, { y: -20, autoAlpha: 0, duration: 0.3, ease: "power2.out", overwrite: true })
  }

  private onScrollEvent(): void {
    if (this.scrollTicking) return
    this.scrollTicking = true
    requestAnimationFrame(() => {
      this.scrollTicking = false
      const y = window.scrollY
      const delta = y - this.lastScrollY
      if (y <= 8 || delta < -6) this.showNav()
      else if (delta > 6) this.hideNav()
      this.lastScrollY = y
    })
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
  }

  /* ----------------------------- public surface ----------------------------- */
  constructor(root: HTMLElement) {
    this.root = root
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
    // hoverTl / toggleTl don't depend on viewport — leave them alone.
    // menuTl bakes in panel.getBoundingClientRect() at build time, so rebuild it.
    this.menuTl?.kill()
    this.menuTl = null
  }

  destroy(): void {
    // timelines
    this.hoverTl?.kill()
    this.toggleTl?.kill()
    this.menuTl?.kill()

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
