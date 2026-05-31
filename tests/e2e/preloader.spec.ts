import { test, expect } from "@playwright/test"

test.describe("Preloader", () => {
  test("disappears and reveals the site under reduced motion", async ({ page }) => {
    // Reduced motion freezes the global GSAP timeline (webgl.ts), so a durationed
    // exit tween would never reach onComplete and the preloader would hang.
    await page.emulateMedia({ reducedMotion: "reduce" })

    await page.goto("/")

    const preloader = page.locator("#loader-container")

    // The preloader must end up hidden (opacity 0 / visibility hidden), not stuck on screen.
    await expect(preloader).toBeHidden({ timeout: 15000 })

    // And the page content underneath must be present/visible (the reveal fired).
    await expect(page.locator("main, .page").first()).toBeVisible()
  })

  test("disappears and reveals the site with motion enabled", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })

    await page.goto("/")

    const preloader = page.locator("#loader-container")
    await expect(preloader).toBeHidden({ timeout: 15000 })
    await expect(page.locator("main, .page").first()).toBeVisible()
  })
})
