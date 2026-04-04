export type CachedRect = {
  top: number
  left: number
  bottom: number
  right: number
  width: number
  height: number
}

export class RectCache {
  private cache = new Map<HTMLElement, CachedRect>()
  private dirty = false
  private listening = false

  private measure(el: HTMLElement): CachedRect {
    const r = el.getBoundingClientRect()
    const scrollX = window.scrollX
    const scrollY = window.scrollY
    return {
      top: r.top + scrollY,
      left: r.left + scrollX,
      bottom: r.bottom + scrollY,
      right: r.right + scrollX,
      width: r.width,
      height: r.height,
    }
  }

  private ensureListener() {
    if (this.listening || typeof window === "undefined") return
    this.listening = true
    window.addEventListener("resize", () => this.resize())
  }

  /** Called on window resize — marks cache as dirty. */
  resize() {
    this.dirty = true
  }

  /** Call on RAF / update tick — re-measures all if dirty. */
  update() {
    if (!this.dirty) return
    this.dirty = false
    for (const el of this.cache.keys()) {
      if (!el.isConnected) {
        this.cache.delete(el)
      } else {
        this.cache.set(el, this.measure(el))
      }
    }
  }

  getRect(el: HTMLElement): CachedRect {
    this.ensureListener()
    const cached = this.cache.get(el)
    if (cached) return cached
    const rect = this.measure(el)
    this.cache.set(el, rect)
    return rect
  }

  remove(el: HTMLElement) {
    this.cache.delete(el)
  }

  toLocal(el: HTMLElement, clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.getRect(el)
    const scrollX = window.scrollX
    const scrollY = window.scrollY
    return {
      x: clientX + scrollX - rect.left,
      y: clientY + scrollY - rect.top,
    }
  }
}
