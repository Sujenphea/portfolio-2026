import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

test.describe("Accessibility", () => {
  test("homepage should have no accessibility violations", async ({ page }) => {
    await page.goto("/")

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze()

    expect(accessibilityScanResults.violations).toEqual([])
  })

  test("homepage should have no critical accessibility violations", async ({ page }) => {
    await page.goto("/")

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()

    expect(accessibilityScanResults.violations).toEqual([])
  })

  test("page should be navigable with keyboard", async ({ page }) => {
    await page.goto("/")

    // Tab through focusable elements
    await page.keyboard.press("Tab")
    const firstFocused = await page.evaluate(() => document.activeElement?.tagName)
    expect(firstFocused).toBeTruthy()

    // Check skip link if exists
    const skipLink = page.locator('[href="#main"], [href="#content"]')
    if (await skipLink.count()) {
      await skipLink.first().focus()
      await expect(skipLink.first()).toBeFocused()
    }
  })

  test("images should have alt text", async ({ page }) => {
    await page.goto("/")

    const images = page.locator("img")
    const count = await images.count()

    for (let i = 0; i < count; i++) {
      const img = images.nth(i)
      const alt = await img.getAttribute("alt")
      const role = await img.getAttribute("role")

      // Images should have alt text OR role="presentation" for decorative images
      const hasAlt = alt !== null
      const isDecoration = role === "presentation" || alt === ""

      expect(hasAlt || isDecoration).toBe(true)
    }
  })

  test("interactive elements should be focusable", async ({ page }) => {
    await page.goto("/")

    const buttons = page.locator("button")
    const links = page.locator("a[href]")

    // Check buttons
    const buttonCount = await buttons.count()
    for (let i = 0; i < buttonCount; i++) {
      const button = buttons.nth(i)
      if (await button.isVisible()) {
        const tabIndex = await button.getAttribute("tabindex")
        expect(tabIndex !== "-1").toBe(true)
      }
    }

    // Check links
    const linkCount = await links.count()
    for (let i = 0; i < linkCount; i++) {
      const link = links.nth(i)
      if (await link.isVisible()) {
        const tabIndex = await link.getAttribute("tabindex")
        expect(tabIndex !== "-1").toBe(true)
      }
    }
  })

  test("page should have proper heading hierarchy", async ({ page }) => {
    await page.goto("/")

    // Use axe's heading-order rule which properly handles document order
    const accessibilityScanResults = await new AxeBuilder({ page }).withRules(["heading-order"]).analyze()

    expect(accessibilityScanResults.violations).toEqual([])
  })

  test("page should have exactly one visible h1", async ({ page }) => {
    await page.goto("/")
    await page.waitForLoadState("networkidle")

    // Count only visible h1 elements (excludes hidden preloaded content)
    const visibleH1s = page.locator("h1:visible")
    const h1Count = await visibleH1s.count()
    expect(h1Count).toBe(1)
  })

  test("page should have lang attribute", async ({ page }) => {
    await page.goto("/")

    const lang = await page.locator("html").getAttribute("lang")
    expect(lang).toBeTruthy()
  })

  test("page should have a title", async ({ page }) => {
    await page.goto("/")

    const title = await page.title()
    expect(title).toBeTruthy()
    expect(title.length).toBeGreaterThan(0)
  })

  test("color contrast should be sufficient", async ({ page }) => {
    await page.goto("/")

    const accessibilityScanResults = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()

    expect(accessibilityScanResults.violations).toEqual([])
  })

  test("focus should be visible", async ({ page }) => {
    await page.goto("/")

    // Tab to first focusable element
    await page.keyboard.press("Tab")

    // Check that there's a visible focus indicator
    const focusedElement = page.locator(":focus")
    await expect(focusedElement).toBeVisible()
  })

  test("color contrast should meet WCAG AA standards", async ({ page }) => {
    await page.goto("/")
    await page.waitForLoadState("networkidle")

    const results = await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze()

    const contrastViolations = results.violations.filter((v) => v.id === "color-contrast")

    expect(contrastViolations).toEqual([])
  })
})

test.describe("Responsive Accessibility", () => {
  test("mobile view should have no accessibility violations", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto("/")

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze()

    expect(accessibilityScanResults.violations).toEqual([])
  })

  test("touch targets should be adequately sized", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto("/")

    const interactiveElements = page.locator("button, a, input, select, textarea")
    const count = await interactiveElements.count()

    for (let i = 0; i < count; i++) {
      const element = interactiveElements.nth(i)
      if (await element.isVisible()) {
        const box = await element.boundingBox()
        if (box) {
          // WCAG 2.5.5 recommends 44x44 minimum touch target
          // Using 24x24 as minimum for inline links
          expect(box.width).toBeGreaterThanOrEqual(24)
          expect(box.height).toBeGreaterThanOrEqual(24)
        }
      }
    }
  })
})
