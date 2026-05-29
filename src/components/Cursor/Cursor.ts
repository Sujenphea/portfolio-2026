import gsap from "gsap"
import { Properties } from "../../utils/properties"
import { queryOrThrow } from "../../utils/utils"
import { VARIANTS, type CursorVariant, type CursorVariantConfig } from "./cursor-variants"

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

  private boundPointerMove = (e: PointerEvent) => {
    this.lastPointer.x = e.clientX
    this.lastPointer.y = e.clientY
    this.xTo(e.clientX)
    this.yTo(e.clientY)
  }

  private boundPointerOver = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const variant = target.dataset.cursor as CursorVariant | undefined
    if (!variant || !(variant in VARIANTS)) return
    this.applyVariant(variant)
  }

  private boundPointerOut = (e: PointerEvent) => {
    if (this.locked) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor]") : null
    if (!target) return
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null
    if (related && target.contains(related)) return
    this.applyVariant("default")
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
    this.locked = true
    this.applyVariant(variant)
  }

  reset(): void {
    this.locked = false
    this.applyVariant("default")
  }

  private applyVariant(variant: CursorVariant): void {
    const target = VARIANTS[variant]
    this.currentVariant = variant
    this.label.innerHTML = target.labelHtml

    this.shapeTween?.kill()
    this.shapeTween = gsap.to(this.shape, {
      width: target.width,
      height: target.height,
      paddingLeft: target.paddingInline,
      paddingRight: target.paddingInline,
      borderRadius: target.borderRadius,
      backgroundColor: target.background,
      color: target.color,
      duration: 0.35,
      ease: "power3.out",
    })
  }

  destroy(): void {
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
  Properties.cursorManager = _cursor
}

export function getCursor(): CursorManager | null {
  return _cursor
}

export function destroyCursor(): void {
  _cursor?.destroy()
  _cursor = null
  Properties.cursorManager = null
}

export type { CursorVariant, CursorVariantConfig }
