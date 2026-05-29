import gsap from "gsap"
import { queryOrNull } from "../utils/utils"

type CardState = { x: number; y: number; rotate: number }

const RESTING: CardState[] = [
  { x: 0, y: 8, rotate: -6 },
  { x: 0, y: 2, rotate: -4 },
  { x: 0, y: 0, rotate: 3 },
  { x: 0, y: 2, rotate: -2 },
  { x: 0, y: 8, rotate: -3 },
]

const EXPANDED: CardState[] = [
  { x: -180, y: -8, rotate: -10 },
  { x: -90, y: -4, rotate: -5 },
  { x: 0, y: -10, rotate: 0 },
  { x: 90, y: -4, rotate: 5 },
  { x: 180, y: -8, rotate: 10 },
]

export class HeroImageStack {
  private _section: HTMLElement
  private _stackEl: HTMLElement | null = null
  private _cards: HTMLElement[] = []
  private _leftText: HTMLElement | null = null
  private _rightText: HTMLElement | null = null
  private _listenersAttached = false
  private _hoverMql: MediaQueryList | null = null
  private _desktopMql: MediaQueryList | null = null
  private _reducedMotionMql: MediaQueryList | null = null

  /* -------------------------------- functions ------------------------------- */
  private _applyResting = () => {
    this._cards.forEach((card, i) => {
      const s = RESTING[i] ?? RESTING[RESTING.length - 1]
      gsap.set(card, {
        xPercent: -50,
        yPercent: -50,
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        transformOrigin: "50% 100%",
      })
    })
  }

  private _setWillChange = (on: boolean) => {
    const value = on ? "transform" : ""
    this._cards.forEach((card) => {
      card.style.willChange = value
    })
    if (this._leftText) this._leftText.style.willChange = value
    if (this._rightText) this._rightText.style.willChange = value
  }

  private _onEnter = () => {
    this._setWillChange(true)

    this._cards.forEach((card, i) => {
      const s = EXPANDED[i] ?? EXPANDED[EXPANDED.length - 1]
      gsap.to(card, {
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        duration: 0.55,
        ease: "power3.out",
        overwrite: true,
        delay: i * 0.025,
      })
    })

    const { leftPush, rightPush } = this._computeTextPush()
    if (this._leftText) {
      gsap.to(this._leftText, { x: leftPush, duration: 0.55, ease: "power3.out", overwrite: true })
    }
    if (this._rightText) {
      gsap.to(this._rightText, { x: rightPush, duration: 0.55, ease: "power3.out", overwrite: true })
    }
  }

  private _computeTextPush() {
    if (!this._stackEl || this._cards.length === 0) return { leftPush: 0, rightPush: 0 }

    const stackRect = this._stackEl.getBoundingClientRect()
    const stackCenterX = stackRect.left + stackRect.width / 2
    const cardWidth = this._cards[0]?.offsetWidth ?? 0
    const halfCard = cardWidth / 2

    // leftmost expanded card edge in viewport coords
    const minCenter = EXPANDED.reduce((m, s) => Math.min(m, s.x), 0)
    const maxCenter = EXPANDED.reduce((m, s) => Math.max(m, s.x), 0)
    const leftmostEdge = stackCenterX + minCenter - halfCard
    const rightmostEdge = stackCenterX + maxCenter + halfCard

    const gap = 24

    let leftPush = 0
    if (this._leftText) {
      const leftRect = this._leftText.getBoundingClientRect()
      const currentX = (gsap.getProperty(this._leftText, "x") as number) || 0
      const restRight = leftRect.right - currentX
      const overlap = restRight + gap - leftmostEdge
      if (overlap > 0) leftPush = -overlap
    }

    let rightPush = 0
    if (this._rightText) {
      const rightRect = this._rightText.getBoundingClientRect()
      const currentX = (gsap.getProperty(this._rightText, "x") as number) || 0
      const restLeft = rightRect.left - currentX
      const overlap = rightmostEdge + gap - restLeft
      if (overlap > 0) rightPush = overlap
    }

    return { leftPush, rightPush }
  }

  private _onLeave = () => {
    let remaining = this._cards.length + (this._leftText ? 1 : 0) + (this._rightText ? 1 : 0)
    const clearOnDone = () => {
      remaining -= 1
      if (remaining <= 0) this._setWillChange(false)
    }

    this._cards.forEach((card, i) => {
      const s = RESTING[i] ?? RESTING[RESTING.length - 1]
      gsap.to(card, {
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        duration: 0.5,
        ease: "power3.inOut",
        overwrite: true,
        onComplete: clearOnDone,
      })
    })

    if (this._leftText) {
      gsap.to(this._leftText, { x: 0, duration: 0.5, ease: "power3.inOut", overwrite: true, onComplete: clearOnDone })
    }
    if (this._rightText) {
      gsap.to(this._rightText, { x: 0, duration: 0.5, ease: "power3.inOut", overwrite: true, onComplete: clearOnDone })
    }
  }

  /* ---------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
  }

  init() {
    const stackEl = queryOrNull<HTMLElement>("[data-hero-stack]", this._section)
    if (!stackEl) return

    const cards = Array.from(stackEl.querySelectorAll<HTMLElement>("[data-hero-card]"))
    if (cards.length === 0) return

    this._stackEl = stackEl
    this._cards = cards
    this._leftText = queryOrNull<HTMLElement>("[data-hero-left-text]", this._section)
    this._rightText = queryOrNull<HTMLElement>("[data-hero-right-text]", this._section)

    this._applyResting()
    if (this._leftText) gsap.set(this._leftText, { x: 0 })
    if (this._rightText) gsap.set(this._rightText, { x: 0 })

    this._hoverMql = window.matchMedia("(hover: hover)")
    this._desktopMql = window.matchMedia("(min-width: 1024px)")
    this._reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)")
    this._hoverMql.addEventListener("change", this._syncInteractivity)
    this._desktopMql.addEventListener("change", this._syncInteractivity)
    this._reducedMotionMql.addEventListener("change", this._syncInteractivity)

    this._syncInteractivity()
  }

  private _syncInteractivity = () => {
    const shouldEnable = !!this._hoverMql?.matches && !!this._desktopMql?.matches && !this._reducedMotionMql?.matches

    if (shouldEnable && !this._listenersAttached && this._stackEl) {
      this._stackEl.addEventListener("pointerenter", this._onEnter)
      this._stackEl.addEventListener("pointerleave", this._onLeave)
      this._listenersAttached = true
    } else if (!shouldEnable && this._listenersAttached && this._stackEl) {
      this._stackEl.removeEventListener("pointerenter", this._onEnter)
      this._stackEl.removeEventListener("pointerleave", this._onLeave)
      this._listenersAttached = false

      // snap back to resting in case we were mid-hover
      const targets: HTMLElement[] = [...this._cards]
      if (this._leftText) targets.push(this._leftText)
      if (this._rightText) targets.push(this._rightText)
      if (targets.length) gsap.killTweensOf(targets)
      this._applyResting()
      if (this._leftText) gsap.set(this._leftText, { x: 0 })
      if (this._rightText) gsap.set(this._rightText, { x: 0 })
    }
  }

  destroy() {
    this._hoverMql?.removeEventListener("change", this._syncInteractivity)
    this._desktopMql?.removeEventListener("change", this._syncInteractivity)
    this._reducedMotionMql?.removeEventListener("change", this._syncInteractivity)
    this._hoverMql = null
    this._desktopMql = null
    this._reducedMotionMql = null

    if (this._listenersAttached && this._stackEl) {
      this._stackEl.removeEventListener("pointerenter", this._onEnter)
      this._stackEl.removeEventListener("pointerleave", this._onLeave)
    }

    const targets: HTMLElement[] = [...this._cards]
    if (this._leftText) targets.push(this._leftText)
    if (this._rightText) targets.push(this._rightText)
    if (targets.length) gsap.killTweensOf(targets)

    this._stackEl = null
    this._cards = []
    this._leftText = null
    this._rightText = null
    this._listenersAttached = false
  }
}
