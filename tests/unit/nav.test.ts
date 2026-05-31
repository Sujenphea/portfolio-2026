import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type Lenis from "lenis"
import { Nav } from "../../src/components/Nav"

/* --------------------------------- helpers -------------------------------- */

function setupDom(): HTMLElement {
  document.body.innerHTML = `
    <header data-main-nav style="opacity:1;visibility:visible">
      <div data-main-nav-meta>meta</div>
      <nav data-main-nav-links>
        <a data-main-nav-item href="/">
          <span data-main-nav-dot></span>
          <span data-main-nav-label>Home</span>
        </a>
        <a data-main-nav-item href="/craft">
          <span data-main-nav-dot></span>
          <span data-main-nav-label>Craft</span>
        </a>
      </nav>
      <button data-main-nav-toggle aria-expanded="false" aria-label="Open navigation menu">
        <span data-main-nav-toggle-dot></span>
        <div data-main-nav-toggle-lines>
          <span data-main-nav-toggle-line="top"></span>
          <span data-main-nav-toggle-line="middle"></span>
          <span data-main-nav-toggle-line="bottom"></span>
        </div>
      </button>
      <div data-mobile-nav-panel hidden>
        <div data-mobile-nav-frame></div>
        <a data-main-nav-mobile-item href="/">
          <span data-main-nav-mobile-label>Home</span>
        </a>
        <div data-mobile-nav-social-item>x</div>
      </div>
    </header>
  `
  return document.querySelector("[data-main-nav]") as HTMLElement
}

function mockMatchMedia(opts: { desktop: boolean; reducedMotion?: boolean }) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => {
      let matches = false
      if (query.includes("prefers-reduced-motion")) matches = !!opts.reducedMotion
      else if (query.includes("min-width")) matches = opts.desktop // 1280px / 1024px gates
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }
    },
  })
}

// drive the pure scroll-decision logic directly (private, accessed for testing)
function scrollTo(nav: Nav, y: number) {
  ;(nav as unknown as { applyScroll(y: number): void }).applyScroll(y)
}
function isHidden(nav: Nav): boolean {
  return (nav as unknown as { barHidden: boolean }).barHidden
}

async function flushGsap() {
  const { default: gsap } = await import("gsap")
  gsap.globalTimeline.progress(1)
}

/* ---------------------------------- tests --------------------------------- */

describe("Nav — desktop auto-hide", () => {
  let nav: Nav

  beforeEach(() => {
    setupDom()
    mockMatchMedia({ desktop: true })
    nav = new Nav(document.querySelector("[data-main-nav]") as HTMLElement)
    nav.init()
  })

  afterEach(async () => {
    nav.destroy()
    document.body.innerHTML = ""
    const { default: gsap } = await import("gsap")
    gsap.globalTimeline.clear()
  })

  it("hides after a deliberate downward scroll past the threshold", () => {
    scrollTo(nav, 200) // > PIN_TOP and accumulates > HIDE_DISTANCE
    expect(isHidden(nav)).toBe(true)
  })

  it("applies the hide tween to the nav root (opacity -> 0)", async () => {
    const root = document.querySelector("[data-main-nav]") as HTMLElement
    scrollTo(nav, 300)
    await flushGsap()
    expect(root.style.opacity).toBe("0")
  })

  it("reveals eagerly on any upward scroll", async () => {
    const root = document.querySelector("[data-main-nav]") as HTMLElement
    scrollTo(nav, 300) // hide
    expect(isHidden(nav)).toBe(true)
    scrollTo(nav, 290) // up by 10px -> reveal
    expect(isHidden(nav)).toBe(false)
    await flushGsap()
    expect(root.style.opacity).toBe("1")
  })

  it("stays visible within the top zone", () => {
    scrollTo(nav, 300) // hide first
    expect(isHidden(nav)).toBe(true)
    scrollTo(nav, 40) // back inside PIN_TOP
    expect(isHidden(nav)).toBe(false)
  })

  it("ignores small downward jitter below the cumulative threshold", () => {
    scrollTo(nav, 300) // hide
    scrollTo(nav, 290) // reveal, resets the accumulator
    expect(isHidden(nav)).toBe(false)

    // small downward nudges that sum to < HIDE_DISTANCE (64px)
    scrollTo(nav, 300) // +10
    scrollTo(nav, 320) // +20
    scrollTo(nav, 340) // +20  (cumulative 50)
    expect(isHidden(nav)).toBe(false)

    scrollTo(nav, 360) // +20  (cumulative 70 > 64)
    expect(isHidden(nav)).toBe(true)
  })
})

describe("Nav — mobile always visible", () => {
  let nav: Nav

  beforeEach(() => {
    setupDom()
    mockMatchMedia({ desktop: false })
    nav = new Nav(document.querySelector("[data-main-nav]") as HTMLElement)
    nav.init()
  })

  afterEach(() => {
    nav.destroy()
    document.body.innerHTML = ""
  })

  it("never hides regardless of scroll distance", () => {
    scrollTo(nav, 500)
    scrollTo(nav, 1000)
    scrollTo(nav, 2000)
    expect(isHidden(nav)).toBe(false)
  })
})

describe("Nav — scroll source", () => {
  beforeEach(() => {
    setupDom()
    mockMatchMedia({ desktop: true })
  })

  afterEach(() => {
    document.body.innerHTML = ""
  })

  it("reads scroll position from Lenis when available", () => {
    const fakeLenis = { scroll: 321, on: vi.fn(), off: vi.fn() } as unknown as Lenis
    const nav = new Nav(document.querySelector("[data-main-nav]") as HTMLElement, fakeLenis)
    nav.init()
    expect((nav as unknown as { scrollY(): number }).scrollY()).toBe(321)
    expect(fakeLenis.on).toHaveBeenCalledWith("scroll", expect.any(Function))
    nav.destroy()
  })

  it("falls back to window.scrollY when Lenis is absent", () => {
    const nav = new Nav(document.querySelector("[data-main-nav]") as HTMLElement)
    nav.init()
    expect((nav as unknown as { scrollY(): number }).scrollY()).toBe(window.scrollY)
    nav.destroy()
  })
})
