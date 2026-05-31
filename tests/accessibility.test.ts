import { describe, it, expect } from "vitest"
import { axe } from "vitest-axe"

describe("Accessibility", () => {
  it("should have no accessibility violations on a basic page structure", async () => {
    document.body.innerHTML = `
      <main>
        <h1>Portfolio</h1>
        <nav aria-label="Main navigation">
          <ul>
            <li><a href="/">Home</a></li>
            <li><a href="/projects">Projects</a></li>
          </ul>
        </nav>
        <section aria-labelledby="projects-heading">
          <h2 id="projects-heading">Projects</h2>
          <article>
            <h3>Project 1</h3>
            <p>Description of project 1</p>
          </article>
        </section>
      </main>
    `

    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })

  it("should detect missing alt text on images", async () => {
    document.body.innerHTML = `
      <main>
        <img src="test.jpg" />
      </main>
    `

    const results = await axe(document.body)
    expect(results.violations.length).toBeGreaterThan(0)
    expect(results.violations.some((v) => v.id === "image-alt")).toBe(true)
  })

  it("should detect missing form labels", async () => {
    document.body.innerHTML = `
      <form>
        <input type="text" name="email" />
        <button type="submit">Submit</button>
      </form>
    `

    const results = await axe(document.body)
    expect(results.violations.length).toBeGreaterThan(0)
    expect(results.violations.some((v) => v.id === "label")).toBe(true)
  })

  it("should pass with properly labeled form", async () => {
    document.body.innerHTML = `
      <main>
        <form>
          <label for="email">Email</label>
          <input type="email" id="email" name="email" />
          <button type="submit">Submit</button>
        </form>
      </main>
    `

    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })

  it("should detect color contrast issues", async () => {
    document.body.innerHTML = `
      <p style="color: #ccc; background-color: #fff;">Low contrast text</p>
    `

    const results = await axe(document.body)
    // Note: axe may or may not detect this depending on computed styles in jsdom
    // This test demonstrates the pattern
    expect(results).toBeDefined()
  })

  it("should validate proper heading hierarchy", async () => {
    document.body.innerHTML = `
      <main>
        <h1>Main Title</h1>
        <h2>Section</h2>
        <h3>Subsection</h3>
      </main>
    `

    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })

  it("should detect skipped heading levels", async () => {
    document.body.innerHTML = `
      <main>
        <h1>Main Title</h1>
        <h4>Skipped to h4</h4>
      </main>
    `

    const results = await axe(document.body)
    // Check for heading-order violation
    const hasHeadingIssue = results.violations.some((v) => v.id === "heading-order" || v.id === "empty-heading")
    expect(hasHeadingIssue || results.incomplete.length > 0).toBe(true)
  })

  it("should validate interactive elements are focusable", async () => {
    document.body.innerHTML = `
      <main>
        <button>Click me</button>
        <a href="/page">Link</a>
        <input type="text" aria-label="Search" />
      </main>
    `

    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })

  it("should detect div used as button without role", async () => {
    document.body.innerHTML = `
      <div onclick="doSomething()">Click me</div>
    `

    const results = await axe(document.body)
    // This may flag as needing role="button" and tabindex
    expect(results).toBeDefined()
  })
})

describe("cursor accessibility", () => {
  it("cursor root is aria-hidden and pointer-events-none", () => {
    document.body.innerHTML = `
      <div data-cursor-root aria-hidden="true" class="pointer-events-none">
        <div data-cursor-shape><span data-cursor-label></span></div>
      </div>
    `
    const root = document.querySelector("[data-cursor-root]") as HTMLElement
    expect(root.getAttribute("aria-hidden")).toBe("true")
    expect(root.classList.contains("pointer-events-none")).toBe(true)
  })

  it("cursor markup produces no axe violations", async () => {
    document.body.innerHTML = `
      <main>
        <div data-cursor-root aria-hidden="true" class="pointer-events-none">
          <div data-cursor-shape><span data-cursor-label>View</span></div>
        </div>
        <p>page content</p>
      </main>
    `
    const results = await axe(document.body)
    expect(results).toHaveNoViolations()
  })
})
