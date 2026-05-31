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

  afterEach(async () => {
    destroyCursor()
    document.body.innerHTML = ""
    const { default: gsap } = await import("gsap")
    gsap.globalTimeline.clear()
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

describe("CursorManager — morph engine", () => {
  beforeEach(() => {
    setupDom()
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("morph('view') swaps the label html immediately and sets the target variant", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("view")
    expect(label.innerHTML).toBe("View")
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("morph('arrow') swaps the label to the inline svg", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("arrow")
    expect(label.innerHTML).toContain("<svg")
    expect(getCursor()!.currentVariant).toBe("arrow")
  })

  it("morph kills the in-flight shape tween before starting a new one", async () => {
    const { default: gsap } = await import("gsap")
    const shape = document.querySelector("[data-cursor-shape]") as HTMLElement
    getCursor()!.morph("view")
    const firstTween = gsap.getTweensOf(shape)[0]
    expect(firstTween).toBeDefined()
    getCursor()!.morph("arrow")
    // After kill, the original tween is no longer in GSAP's active list for the shape.
    expect(gsap.getTweensOf(shape)).not.toContain(firstTween)
  })

  it("reset() returns to the default variant", () => {
    const label = document.querySelector("[data-cursor-label]") as HTMLElement
    getCursor()!.morph("view")
    getCursor()!.reset()
    expect(getCursor()!.currentVariant).toBe("default")
    expect(label.innerHTML).toBe("")
  })

  it("re-applying the same variant is a no-op (no tween restart)", async () => {
    const { default: gsap } = await import("gsap")
    const shape = document.querySelector("[data-cursor-shape]") as HTMLElement
    getCursor()!.morph("view")
    const firstTween = gsap.getTweensOf(shape)[0]
    getCursor()!.morph("view") // same variant
    expect(gsap.getTweensOf(shape)).toContain(firstTween)
  })
})

describe("CursorManager — declarative data-cursor", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <a id="view-link" href="#" data-cursor="view">view link</a>
      <a id="arrow-link" href="#" data-cursor="arrow">arrow link</a>
      <span id="plain">plain</span>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px">
          <span data-cursor-label></span>
        </div>
      </div>
    `
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    vi.useRealTimers()
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("morphs to the variant on pointerover of a [data-cursor] element", () => {
    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("does not morph on pointerover of a plain element", () => {
    const plain = document.getElementById("plain") as HTMLElement
    plain.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    expect(getCursor()!.currentVariant).toBe("default")
  })

  it("resets on pointerout when leaving the element entirely", () => {
    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    link.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    expect(getCursor()!.currentVariant).toBe("default")
  })

  it("does not reset when pointerout moves into a descendant", () => {
    document.body.innerHTML = `
      <a id="parent" href="#" data-cursor="view"><span id="child">x</span></a>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px"><span data-cursor-label></span></div>
      </div>
    `
    destroyCursor()
    initCursor()
    const parent = document.getElementById("parent") as HTMLElement
    const child = document.getElementById("child") as HTMLElement
    parent.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    parent.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: child }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("debounces declarative variant changes by ~40ms", () => {
    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("default") // pending, not applied yet
    vi.advanceTimersByTime(45)
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("does not flash default when crossing between two [data-cursor] elements", () => {
    const viewLink = document.getElementById("view-link") as HTMLAnchorElement
    const arrowLink = document.getElementById("arrow-link") as HTMLAnchorElement

    viewLink.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45)
    expect(getCursor()!.currentVariant).toBe("view")

    // pointerout from view-link toward arrow-link should NOT queue a default reset
    viewLink.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: arrowLink }))
    arrowLink.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: viewLink }))
    vi.advanceTimersByTime(45)
    expect(getCursor()!.currentVariant).toBe("arrow")
  })
})

describe("CursorManager — imperative lock", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <a id="arrow-link" href="#" data-cursor="arrow">arrow link</a>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px"><span data-cursor-label></span></div>
      </div>
    `
    mockMatchMedia(() => false)
    initCursor()
  })

  afterEach(() => {
    destroyCursor()
    document.body.innerHTML = ""
  })

  it("imperative morph locks the variant against the delegated listener", () => {
    getCursor()!.morph("view")
    const link = document.getElementById("arrow-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    expect(getCursor()!.currentVariant).toBe("view")
  })

  it("reset() releases the lock", () => {
    vi.useFakeTimers()
    getCursor()!.morph("view")
    getCursor()!.reset()
    const link = document.getElementById("arrow-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    vi.advanceTimersByTime(45) // > DECLARATIVE_DEBOUNCE_MS (40)
    expect(getCursor()!.currentVariant).toBe("arrow")
    vi.useRealTimers()
  })

  it("imperative morph clears a pending debounced declarative change", () => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <a id="view-link" href="#" data-cursor="view">view link</a>
      <div data-cursor-root style="opacity:0">
        <div data-cursor-shape style="width:8px;height:8px"><span data-cursor-label></span></div>
      </div>
    `
    destroyCursor()
    initCursor()

    const link = document.getElementById("view-link") as HTMLAnchorElement
    link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: document.body }))
    // pending "view"; not yet applied
    expect(getCursor()!.currentVariant).toBe("default")

    // imperative morph wins and clears the pending timer
    getCursor()!.morph("arrow")
    expect(getCursor()!.currentVariant).toBe("arrow")

    // even after the debounce window, the pending "view" should not fire
    vi.advanceTimersByTime(60)
    expect(getCursor()!.currentVariant).toBe("arrow")

    vi.useRealTimers()
  })
})
