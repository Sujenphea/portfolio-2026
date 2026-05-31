import gsap from "gsap"
import { queryOrThrow } from "../../utils/utils"
import { VARIANTS, type CursorVariant, type CursorVariantConfig } from "./cursor-variants"

const DECLARATIVE_DEBOUNCE_MS = 40

export class CursorManager {
  private root: HTMLElement
  private shape: HTMLElement
  private label: HTMLElement

  private xTo: (x: number) => void
  private yTo: (y: number) => void

  lastPointer = { x: 0, y: 0 }
  currentVariant: CursorVariant = "default"
  private shapeTween: gsap.core.Tween | null = null
  private locked = false
  private pendingTimer: ReturnType<typeof setTimeout> | null = null
  private pendingFillTarget: HTMLElement | null = null
  private fillLocked = false

  private boundPointerMove = (e: PointerEvent) => {
    this.lastPointer.x = e.clientX
    this.lastPointer.y = e.clientY
    if (this.fillLocked) return
    this.xTo(e.clientX)
    this.yTo(e.clientY)
  }

  private boundPointerOver = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const variant = target.dataset.cursor as CursorVariant | undefined
    if (!variant || !(variant in VARIANTS)) return
    if (variant === "fill") {
      this.pendingFillTarget = target
    }
    this.requestVariant(variant)
  }

  private boundPointerOut = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null
    if (related && target.contains(related)) return
    if (related instanceof Element) {
      const relatedCursor = related.closest<HTMLElement>("[data-cursor]")
      if (relatedCursor && relatedCursor !== target) return
    }
    this.requestVariant("default")
  }

  constructor() {
    this.root = queryOrThrow<HTMLElement>("[data-cursor-root]")
    this.shape = queryOrThrow<HTMLElement>("[data-cursor-shape]", this.root)
    this.label = queryOrThrow<HTMLElement>("[data-cursor-label]", this.root)

    this.xTo = gsap.quickTo(this.root, "x", { duration: 0.25, ease: "power3" })
    this.yTo = gsap.quickTo(this.root, "y", { duration: 0.25, ease: "power3" })

    window.addEventListener("pointermove", this.boundPointerMove, { passive: true })
    document.addEventListener("pointerover", this.boundPointerOver)
    document.addEventListener("pointerout", this.boundPointerOut)
  }

  show(): void {
    gsap.to(this.root, { opacity: 1, duration: 0.2, ease: "power2.out" })
  }

  morph(variant: CursorVariant): void {
    this.clearPending()
    this.locked = true
    this.applyVariant(variant)
  }

  reset(): void {
    this.clearPending()
    this.locked = false
    this.applyVariant("default")
  }

  private clearPending(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer)
      this.pendingTimer = null
    }
  }

  private requestVariant(variant: CursorVariant): void {
    if (this.currentVariant === variant) {
      if (this.pendingTimer !== null) {
        clearTimeout(this.pendingTimer)
        this.pendingTimer = null
      }
      return
    }
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer)
    }
    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = null
      this.applyVariant(variant)
    }, DECLARATIVE_DEBOUNCE_MS)
  }

  private applyVariant(variant: CursorVariant): void {
    if (this.currentVariant === variant) return

    if (this.currentVariant === "fill" && variant !== "fill") {
      this.fillLocked = false
      this.xTo(this.lastPointer.x)
      this.yTo(this.lastPointer.y)
      this.root.classList.remove("cursor-blend-difference")
      this.pendingFillTarget = null
    }

    if (variant === "fill") {
      const target = this.pendingFillTarget
      if (!target) {
        this.applyVariant("default")
        return
      }

      const rect = target.getBoundingClientRect()
      const computedRadius = parseFloat(getComputedStyle(target).borderRadius) || 0
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height / 2

      this.currentVariant = "fill"
      this.label.innerHTML = ""
      this.fillLocked = true
      this.root.classList.add("cursor-blend-difference")

      this.xTo(centerX)
      this.yTo(centerY)

      const config = VARIANTS.fill
      this.shapeTween?.kill()
      this.shapeTween = gsap.to(this.shape, {
        width: rect.width,
        height: rect.height,
        paddingLeft: 0,
        paddingRight: 0,
        borderRadius: computedRadius,
        backgroundColor: config.background,
        color: config.color,
        duration: 0.35,
        ease: "power3.out",
      })
      return
    }

    const config = VARIANTS[variant]
    this.currentVariant = variant
    this.label.innerHTML = config.labelHtml

    this.shapeTween?.kill()
    this.shapeTween = gsap.to(this.shape, {
      width: config.width,
      height: config.height,
      paddingLeft: config.paddingInline,
      paddingRight: config.paddingInline,
      borderRadius: config.borderRadius,
      backgroundColor: config.background,
      color: config.color,
      duration: 0.35,
      ease: "power3.out",
    })
  }

  destroy(): void {
    this.fillLocked = false
    this.pendingFillTarget = null
    this.root.classList.remove("cursor-blend-difference")
    this.clearPending()
    window.removeEventListener("pointermove", this.boundPointerMove)
    document.removeEventListener("pointerover", this.boundPointerOver)
    document.removeEventListener("pointerout", this.boundPointerOut)
    this.shapeTween?.kill()
    gsap.killTweensOf(this.root)
    gsap.killTweensOf(this.shape)
  }
}

let _cursor: CursorManager | null = null

export function initCursor(): void {
  if (_cursor) return

  const isTouch = window.matchMedia("(hover: none), (pointer: coarse)").matches
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (isTouch || reducedMotion) return

  _cursor = new CursorManager()
}

export function getCursor(): CursorManager | null {
  return _cursor
}

export function destroyCursor(): void {
  _cursor?.destroy()
  _cursor = null
}

export type { CursorVariant, CursorVariantConfig }
