import MinSignal from "min-signal"
import { Properties } from "../utils/properties"

const ORIGIN = window.location.origin
const URL_PREFIX_REGEX = new RegExp(`^${ORIGIN.replace(/\//g, "\\/")}`)

/** Metadata extracted from fetched pages */
type PageMeta = {
  title: string
  description: string | null
  ogTitle: string | null
  ogDescription: string | null
  ogImage: string | null
}

/** Route cache entry */
type RouteEntry = {
  title: string
  dom: HTMLElement
  meta: PageMeta
}

export class RouteManager {
  routes: { [url: string]: RouteEntry } = {}

  // html
  domContainer: HTMLElement
  private ariaLiveRegion: HTMLElement | null = null
  private loadingIndicator: HTMLElement | null = null

  // internal
  private _transitioning = false
  private pendingNavigation: string | null = null
  private scrollPositions = new Map<string, number>()

  // events
  onNewRoute = new MinSignal()
  onRouteChange = new MinSignal()

  // variables
  currPath: string
  pendingPath: string | null = null
  pendingHash: string | null = null

  /* ---------------------------------- utils --------------------------------- */
  // Removes leading/trailing slashes from a path string
  removePathSlashes(path: string): string {
    return path.replace(/^\/+|\/+$/g, "")
  }

  // Extracts a normalized pathname from a full URL (removes domain, query, hash)
  getParsedPath(url: string): string {
    const withoutPrefix = url.replace(URL_PREFIX_REGEX, "")
    const pathOnly = withoutPrefix.split("#")[0].split("?")[0]
    return this.removePathSlashes(pathOnly)
  }

  getInitialRoute(url: string) {
    try {
      const { pathname } = new URL(url, "http://dummy") // Base URL ensures relative paths are handled
      const segments = pathname.replace(/^\/+|\/+$/g, "").split("/")
      return segments.length > 0 && segments[0] ? `${segments[0]}` : ""
    } catch {
      return "/" // Return root if the URL is invalid
    }
  }

  getSlug(path: string): string {
    const segments = path.split("/")
    return segments[1] || ""
  }

  private saveScrollPosition() {
    this.scrollPositions.set(this.currPath, window.scrollY)
  }

  /**
   * Extract metadata from a parsed HTML document
   */
  private extractPageMeta(doc: Document): PageMeta {
    const title = doc.querySelector("title")?.textContent || ""
    const description = doc.querySelector('meta[name="description"]')?.getAttribute("content") || null
    const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute("content") || null
    const ogDescription = doc.querySelector('meta[property="og:description"]')?.getAttribute("content") || null
    const ogImage = doc.querySelector('meta[property="og:image"]')?.getAttribute("content") || null

    return { title, description, ogTitle, ogDescription, ogImage }
  }

  /**
   * Update document meta tags for SEO
   */
  private updateMetaTags(meta: PageMeta): void {
    // Update title
    if (meta.title) {
      document.title = meta.title
    }

    // Update or create description meta tag
    this.setMetaTag("description", meta.description, "name")

    // Update Open Graph tags
    this.setMetaTag("og:title", meta.ogTitle, "property")
    this.setMetaTag("og:description", meta.ogDescription, "property")
    this.setMetaTag("og:image", meta.ogImage, "property")
  }

  /**
   * Set or create a meta tag
   */
  private setMetaTag(name: string, content: string | null, attributeType: "name" | "property"): void {
    if (!content) return

    const selector = `meta[${attributeType}="${name}"]`
    let metaTag = document.querySelector(selector) as HTMLMetaElement | null

    if (metaTag) {
      metaTag.content = content
    } else {
      metaTag = document.createElement("meta")
      metaTag.setAttribute(attributeType, name)
      metaTag.content = content
      document.head.appendChild(metaTag)
    }
  }

  /**
   * Create aria-live region for screen reader announcements
   */
  private createAriaLiveRegion(): HTMLElement {
    const existing = document.getElementById("route-announcer")
    if (existing) return existing

    const region = document.createElement("div")
    region.id = "route-announcer"
    region.setAttribute("aria-live", "polite")
    region.setAttribute("aria-atomic", "true")
    region.className = "sr-only"
    // Visually hidden but accessible to screen readers
    region.style.cssText = `
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    `
    document.body.appendChild(region)
    return region
  }

  /**
   * Announce page title to screen readers
   */
  private announcePageChange(title: string): void {
    if (!this.ariaLiveRegion) {
      this.ariaLiveRegion = this.createAriaLiveRegion()
    }
    // Clear and set with a small delay to ensure announcement
    this.ariaLiveRegion.textContent = ""
    requestAnimationFrame(() => {
      if (this.ariaLiveRegion) {
        this.ariaLiveRegion.textContent = `Navigated to ${title}`
      }
    })
  }

  /**
   * Reset focus to main content or body for accessibility
   */
  private resetFocus(): void {
    const mainElement = document.querySelector("main") || document.querySelector("[role='main']")
    if (mainElement instanceof HTMLElement) {
      // Make main focusable if not already
      if (!mainElement.hasAttribute("tabindex")) {
        mainElement.setAttribute("tabindex", "-1")
      }
      mainElement.focus({ preventScroll: true })
    } else {
      // Fallback to body
      document.body.focus()
    }
  }

  private toggleLoadingState(isLoading: boolean): void {
    // data attribute for styling hooks
    document.body.dataset.routeLoading = isLoading ? "true" : "false"

    if (!this.loadingIndicator) {
      const indicator = document.createElement("div")
      indicator.id = "route-loading-indicator"
      indicator.setAttribute("role", "status")
      indicator.setAttribute("aria-live", "polite")
      indicator.textContent = "Navigating…"
      indicator.style.cssText = `
        position: fixed;
        bottom: 14px;
        right: 14px;
        padding: 6px 10px;
        background: rgba(17, 24, 39, 0.9);
        color: white;
        font-size: 12px;
        letter-spacing: 0.02em;
        border-radius: 9999px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.25);
        transition: opacity 0.2s ease;
        opacity: 0;
        pointer-events: none;
        z-index: 50;
      `
      document.body.appendChild(indicator)
      this.loadingIndicator = indicator
    }

    if (this.loadingIndicator) {
      this.loadingIndicator.style.opacity = isLoading ? "1" : "0"
    }
  }

  private setTransitioning(isTransitioning: boolean, targetPath?: string) {
    this._transitioning = isTransitioning
    if (isTransitioning && targetPath) {
      this.pendingNavigation = targetPath
    }
    if (!isTransitioning) {
      this.pendingNavigation = null
    }
    this.toggleLoadingState(isTransitioning)
  }

  /* ---------------------------------- logic --------------------------------- */
  replaceDom(route: RouteEntry): void {
    this.domContainer.replaceChildren()
    this.domContainer.prepend(route.dom)
    this.attachLinkEvents()
  }

  async prefetchUrl(url: string): Promise<void> {
    if (this.routes[url]) {
      return
    }

    try {
      const response = await fetch(`/${url}`)
      const data = await response.text()

      const parser = new DOMParser()
      const doc = parser.parseFromString(data, "text/html")

      const pageElement = doc.querySelector(".page")

      if (pageElement) {
        // Extract metadata from the fetched document
        const meta = this.extractPageMeta(doc)

        this.routes[url] = {
          title: meta.title || pageElement.id,
          dom: pageElement as HTMLElement,
          meta,
        }

        if (this.pendingPath !== null) {
          this.replaceDom(this.routes[url])
          this.pendingPath = null
        }
      } else {
        console.error("Error fetching or parsing page content:")
      }
    } catch (err) {
      console.error("Error fetching or parsing page content:", err)
    }
  }

  // Extracts the hash fragment from a URL (e.g. "#work" from "/#work")
  private getHash(url: string): string | null {
    const withoutPrefix = url.replace(URL_PREFIX_REGEX, "")
    const hashIndex = withoutPrefix.indexOf("#")
    if (hashIndex === -1) return null
    return withoutPrefix.slice(hashIndex)
  }

  // Sends an event through the emitter but does not handle routing
  push(url: string) {
    const parsed = this.getParsedPath(url)
    const hash = this.getHash(url)

    // same page hash navigation - just scroll to the section
    if (parsed === this.currPath && hash) {
      this.scrollToHash(hash)
      return
    }

    if (this._transitioning && this.pendingNavigation && this.pendingNavigation !== parsed) {
      return
    }

    this.pendingHash = hash
    this.setTransitioning(true, parsed)

    this.onNewRoute.dispatch(parsed)
  }

  /* --------------------------------- events --------------------------------- */
  async onPopState(): Promise<void> {
    const parsedUrl = this.getParsedPath(window.location.pathname)

    if (this._transitioning && this.pendingNavigation && parsedUrl !== this.pendingNavigation) {
      return
    }

    this.setTransitioning(true, parsedUrl)

    if (this.currPath !== parsedUrl) {
      // Restore scroll position if available
      const savedScroll = this.scrollPositions.get(parsedUrl)

      let route = this.routes[parsedUrl]

      // If route not cached, fetch it
      if (!route) {
        await this.prefetchUrl(parsedUrl)
        route = this.routes[parsedUrl]
      }

      if (route) {
        this.replaceDom(route)
        this.updateMetaTags(route.meta)
        this.announcePageChange(route.title)
        this.resetFocus()
      } else {
        // Fallback: hard navigation if fetch failed
        console.warn(`[RouteManager] Failed to load route "${parsedUrl}", falling back to hard navigation`)
        window.location.href = `/${parsedUrl}`
        return
      }

      this.currPath = parsedUrl
      this.onRouteChange.dispatch(parsedUrl)
      this.pendingNavigation = null

      // Restore scroll after DOM update
      if (savedScroll !== undefined) {
        requestAnimationFrame(() => window.scrollTo(0, savedScroll))
      }
    } else {
      this.setTransitioning(false)
    }
  }

  onLinkClick(el: HTMLAnchorElement, ev: MouseEvent) {
    if (this._transitioning) {
      ev.preventDefault()
      return
    }

    const isNewTab =
      ev.ctrlKey || // Ctrl+Click (Windows/Linux)
      ev.metaKey || // Cmd+Click (Mac)
      ev.button === 1 || // Middle mouse click
      el.target === "_blank" // Explicit new tab target

    if (!isNewTab) {
      ev.preventDefault()
      this.push(el.href)
    }
  }

  attachLinkEvents() {
    const linkEls = document.querySelectorAll("a")
    linkEls.forEach((el) => {
      if (el.dataset.hasClickParsed) {
        return
      }
      el.dataset.hasClickParsed = "true"

      // create event listeners
      const isInternallink = el.href.indexOf(window.location.origin) === 0 || el.href.indexOf("/") === 0
      if (isInternallink) {
        // prefetch on mouse enter
        el.addEventListener("mouseenter", () => {
          const parsedUrl = this.getParsedPath(el.href)
          this.prefetchUrl(parsedUrl)
        })

        // click event
        el.addEventListener("click", this.onLinkClick.bind(this, el))
      }
    })
  }

  /* --------------------------------- public --------------------------------- */
  constructor() {
    // setup html
    this.domContainer = document.getElementById("page-container") as HTMLElement

    // setup events
    this.onPopState = this.onPopState.bind(this)
    window.addEventListener("popstate", this.onPopState)

    // setup internal state
    this.currPath = this.getParsedPath(window.location.pathname)
    this.setTransitioning(true, this.currPath)

    // setup links hijacker
    this.attachLinkEvents()
  }

  async navigateTo(url: string): Promise<void> {
    const parsedUrl = this.getParsedPath(url)

    if (this._transitioning && this.pendingNavigation && parsedUrl !== this.pendingNavigation) {
      return
    }
    this.setTransitioning(true, parsedUrl)

    if (this.currPath !== parsedUrl) {
      // Save current scroll position before navigating
      this.saveScrollPosition()

      // update history
      window.history.pushState({ path: parsedUrl }, "", `/${url}`)

      // update dom
      let route = this.routes[parsedUrl]
      if (route) {
        this.replaceDom(route)
        this.pendingPath = null
      } else {
        this.pendingPath = parsedUrl
        await this.prefetchUrl(parsedUrl) // wait for prefetching to finish
        route = this.routes[parsedUrl]
      }

      // Update SEO and accessibility after route is loaded
      if (route) {
        this.updateMetaTags(route.meta)
        this.announcePageChange(route.title)
        this.resetFocus()
      }

      // Scroll to top on new navigation
      window.scrollTo(0, 0)

      // post update
      this.onRouteChange.dispatch(parsedUrl)
      this.currPath = parsedUrl
      this.pendingNavigation = null
    } else {
      this.setTransitioning(false)
    }
  }

  completeTransition() {
    this.setTransitioning(false)

    if (this.pendingHash) {
      const hash = this.pendingHash
      this.pendingHash = null
      // defer scroll to next frame so Lenis has started
      requestAnimationFrame(() => this.scrollToHash(hash))
    }
  }

  private scrollToHash(hash: string) {
    const target = document.querySelector(hash) as HTMLElement | null
    if (target) {
      Properties.lenis.scrollTo(target, { offset: -40 })
    }
  }

  /**
   * Clean up event listeners and resources
   * Call this when destroying the RouteManager instance
   */
  destroy(): void {
    window.removeEventListener("popstate", this.onPopState)

    // Remove aria-live region
    if (this.ariaLiveRegion) {
      this.ariaLiveRegion.remove()
      this.ariaLiveRegion = null
    }
    if (this.loadingIndicator) {
      this.loadingIndicator.remove()
      this.loadingIndicator = null
    }

    // Clear cached routes
    this.routes = {}
    this.scrollPositions.clear()

    // Recreate signals to clear all listeners
    this.onNewRoute = new MinSignal()
    this.onRouteChange = new MinSignal()
  }
}
