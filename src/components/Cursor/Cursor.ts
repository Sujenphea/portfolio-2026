import { queryOrThrow } from "../../utils/utils"
import { type CursorVariant, type CursorVariantConfig } from "./cursor-variants"

export class CursorManager {
  private root: HTMLElement
  private shape: HTMLElement
  private label: HTMLElement

  constructor() {
    this.root = queryOrThrow<HTMLElement>("[data-cursor-root]")
    this.shape = queryOrThrow<HTMLElement>("[data-cursor-shape]", this.root)
    this.label = queryOrThrow<HTMLElement>("[data-cursor-label]", this.root)
  }

  show(): void {
    // implemented in Task 4
  }

  morph(variant: CursorVariant): void {
    void variant
    // implemented in Task 5
  }

  reset(): void {
    this.morph("default")
  }

  destroy(): void {
    // implemented in Task 7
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
