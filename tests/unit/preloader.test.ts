import { describe, expect, it } from "vitest"
import { formatProgress } from "../../src/components/Preloader/preloaderUtils"

describe("formatProgress", () => {
  it("zero-pads to three digits", () => {
    expect(formatProgress(0)).toBe("000")
    expect(formatProgress(7)).toBe("007")
    expect(formatProgress(42)).toBe("042")
  })

  it("rounds to the nearest integer", () => {
    expect(formatProgress(46.4)).toBe("046")
    expect(formatProgress(46.6)).toBe("047")
  })

  it("clamps into the 0-100 range", () => {
    expect(formatProgress(-5)).toBe("000")
    expect(formatProgress(150)).toBe("100")
  })

  it("renders a full 100 without truncation", () => {
    expect(formatProgress(100)).toBe("100")
  })
})
