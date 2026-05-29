import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CursorManager, getCursor, initCursor, destroyCursor } from "../../src/components/Cursor/Cursor"

function setupDom() {
  document.body.innerHTML = `
    <div data-cursor-root style="opacity:0">
      <div data-cursor-shape style="width:8px;height:8px">
        <span data-cursor-label></span>
      </div>
    </div>
  `
}

function mockMatchMedia(matches: (query: string) => boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: matches(query),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  })
}

describe("CursorManager — pointer tracking", () => {
  beforeEach(() => {
    setupDom()
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("attaches a pointermove listener that updates the carrier transform", () => {
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 123, clientY: 456 }))
    expect(getCursor()).not.toBeNull()
    expect(getCursor()!.lastPointer).toEqual({ x: 123, y: 456 })
    void root
  })

  it("show() fades the root to opacity 1", async () => {
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    getCursor()!.show()
    const { default: gsap } = await import("gsap")
    gsap.globalTimeline.progress(1)
    expect(root.style.opacity).toBe("1")
  })
})

describe("CursorManager — environment gate", () => {
  beforeEach(() => {
    setupDom()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("does not instantiate on touch devices", () => {
    mockMatchMedia((q) => q.includes("hover: none") || q.includes("pointer: coarse"))
    initCursor()
    expect(getCursor()).toBeNull()
  })

  it("does not instantiate when prefers-reduced-motion is set", () => {
    mockMatchMedia((q) => q.includes("prefers-reduced-motion"))
    initCursor()
    expect(getCursor()).toBeNull()
  })

  it("instantiates on a desktop pointer with full motion", () => {
    mockMatchMedia(() => false)
    initCursor()
    expect(getCursor()).toBeInstanceOf(CursorManager)
  })
})
