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
