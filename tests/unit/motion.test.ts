import { afterEach, describe, expect, it, vi } from "vitest"
import { prefersReducedMotion } from "../../src/utils/motion"

const mockMatchMedia = (matches: boolean) => {
  const fn = vi.fn().mockReturnValue({ matches } as MediaQueryList)
  vi.stubGlobal("matchMedia", fn)
  return fn
}

describe("prefersReducedMotion", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("returns true when the reduce query matches", () => {
    mockMatchMedia(true)
    expect(prefersReducedMotion()).toBe(true)
  })

  it("returns false when the reduce query does not match", () => {
    mockMatchMedia(false)
    expect(prefersReducedMotion()).toBe(false)
  })

  it("queries the reduce media feature", () => {
    const fn = mockMatchMedia(false)
    prefersReducedMotion()
    expect(fn).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)")
  })
})
