import Lenis from "lenis"
import { PreloaderManager } from "../components/Preloader/PreloaderManager"
import { BaseDomManager } from "../domManagers/BaseDomManager"
import { CaseStudyDomManager } from "../domManagers/CaseStudyDomManager"
import { CraftDomManager } from "../domManagers/CraftDomManager"
import { HomeDomManager } from "../domManagers/HomeDomManager"
import { NotFoundDomManager } from "../domManagers/NotFoundDomManager"
import { PageDomController } from "../domManagers/PageDomController"
import { WebglEngine } from "../experience/webgl"
import { destroyCursor, getCursor, initCursor } from "../components/Cursor/Cursor"
import { Nav } from "../components/Nav"
import { Input } from "../utils/input"
import { Properties } from "../utils/properties"
import { RAFCollection } from "../utils/RAFCollection"
import { DomScrollManager } from "./DomScrollManager"
import { RouteManager } from "./RouteManager"

class AppManager {
  // components
  gl: WebglEngine

  // components
  preloaderManager: PreloaderManager
  pageDomController: PageDomController
  nav: Nav | null = null

  // variables
  size = { width: 0, height: 0 }
  dateTime = performance.now()
  scrollCleanupCounter = 0

  /* ---------------------------------- utils --------------------------------- */
  registerDomManager(path: string, factory: (root: HTMLElement) => BaseDomManager) {
    this.pageDomController.register(path, factory)
  }

  /* --------------------------------- events --------------------------------- */
  onPushRoute(url: string) {
    getCursor()?.reset()
    this.gl.onPushRoute(url)
  }

  onInitialAssetsLoaded() {
    this.gl.onInitialAssetsLoaded()
  }

  animateInContent() {
    this.gl.animateInContent()
    this.pageDomController.transitionIn()
    getCursor()?.show()
  }

  onProgress(percent: number) {
    this.preloaderManager.animatePreloader(percent)
  }

  onRouteChange(path: string) {
    const pageEl = Properties.routeManager.domContainer.querySelector(".page")
    if (pageEl instanceof HTMLElement) {
      // use data-page attribute if present (e.g. 404), otherwise use route path
      const pageName = pageEl.dataset.page || path
      this.pageDomController.mount(pageName, pageEl)
    }
  }

  /* --------------------------------- public --------------------------------- */
  resize() {
    const sizerEl = document.getElementById("sizer")
    if (!sizerEl) {
      return
    }

    const sizerBounds = sizerEl.getBoundingClientRect()
    const newWidth = sizerBounds.width
    const newHeight = sizerBounds.height

    // update
    if (this.size.width !== newWidth || this.size.height !== newHeight) {
      this.size.width = newWidth
      this.size.height = newHeight

      // update viewport size
      Properties.viewportWidth = newWidth
      Properties.viewportHeight = newHeight
      Properties.globalUniforms.u_resolution.value.set(newWidth * Properties.dpr, newHeight * Properties.dpr)

      Properties.lenis?.resize()
      Properties.domScrollManager?.resize()

      this.gl.resize(newWidth, newHeight)
      this.nav?.resize()
    }
  }

  update() {
    window.requestAnimationFrame(this.boundUpdate)

    // get time
    const currDateTime = performance.now()
    let delta = (currDateTime - this.dateTime) / 1e3
    this.dateTime = currDateTime
    delta = Math.min(delta, 1 / 20)

    // update uniforms
    Properties.deltaTime = delta
    Properties.globalUniforms.u_deltaTime.value = delta

    Properties.time += delta
    Properties.globalUniforms.u_time.value += delta

    // update managers
    Properties.lenis?.raf(Properties.time * 1000)
    RAFCollection.rafArray.forEach((v) => v.callback(Properties.deltaTime))

    // update
    this.gl.update(delta)

    // post update
    Input.postUpdate()
  }

  // Pre-bound methods to avoid creating new functions
  private boundUpdate = this.update.bind(this)
  private boundResize = this.resize.bind(this)
  private boundRouteChange = this.onRouteChange.bind(this)

  constructor() {
    Input.preInit()

    initCursor()
    Properties.cursorManager = getCursor()

    // Initialize scroll
    Properties.lenis = new Lenis({
      autoRaf: false, // we’ll drive it manually
      autoResize: false,
      smoothWheel: true,
      gestureOrientation: "vertical",
      syncTouch: true, // mimic touch scroll for stable syncing
      syncTouchLerp: 0.4, // default; increase for smoother, decrease for snappier
      touchInertiaExponent: 2, // lower (~1.3–1.6) for less overshoot on mobile
      // touchMultiplier: 2,
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - 2 ** (-10 * t)),
    })
    Properties.lenis.scrollTo(0, { immediate: true })
    window.scrollTo(0, 0)
    Properties.domScrollManager = new DomScrollManager()
    Properties.lenis.on("scroll", () => {
      // Cleanup every 100 scroll events instead of random
      this.scrollCleanupCounter++
      if (this.scrollCleanupCounter >= 100) {
        this.scrollCleanupCounter = 0
        Properties.domScrollManager.cleanup()
      }
    })

    // setup engine
    this.gl = new WebglEngine()

    // Initialize routing
    Properties.routeManager = new RouteManager()
    Properties.routeManager.onNewRoute.add(this.onPushRoute.bind(this))
    Properties.routeManager.onRouteChange.add(this.boundRouteChange)

    // Page DOM managers
    this.pageDomController = new PageDomController()
    this.pageDomController.register("", (root) => new HomeDomManager(root))
    this.pageDomController.register("craft", (root) => new CraftDomManager(root))
    this.pageDomController.register("case-study/forma", (root) => new CaseStudyDomManager(root))
    this.pageDomController.register("case-study/atlas", (root) => new CaseStudyDomManager(root))
    this.pageDomController.register("404", (root) => new NotFoundDomManager(root))

    // nav (persists across routes)
    const navRoot = document.querySelector("[data-main-nav]")
    if (navRoot instanceof HTMLElement) {
      this.nav = new Nav(navRoot, Properties.lenis)
      this.nav.init()
    }

    // Initialize preloader
    this.preloaderManager = new PreloaderManager()
    Properties.loader.onBeforeResolve.addOnce(this.onInitialAssetsLoaded.bind(this))
    Properties.loader.onLoadAnimationComplete.addOnce(this.animateInContent.bind(this))
    Properties.loader.onProgress.add(this.onProgress.bind(this))
    Properties.loader.load()

    // Start update loop and resize handling
    this.resize()
    window.addEventListener("resize", this.boundResize)
    this.update()

    // Mount initial DOM manager (after resize so Properties.viewportWidth is set)
    this.onRouteChange(Properties.routeManager.currPath)
  }

  /**
   * Clean up all resources and event listeners.
   * Call this when destroying the application.
   */
  destroy(): void {
    // Remove event listeners
    window.removeEventListener("resize", this.boundResize)

    // Stop RAF loop by not requesting next frame
    // (boundUpdate won't be called after this)

    // Clean up managers
    Properties.routeManager?.destroy()
    Properties.domScrollManager?.destroy()
    Properties.lenis?.destroy()
    Properties.loader?.destroy()
    this.pageDomController?.destroy()
    this.nav?.destroy()
    this.nav = null
    Properties.cursorManager = null
    destroyCursor()

    // Clear RAF collection
    RAFCollection.clear()

    // Reset Properties
    Properties.time = 0
    Properties.deltaTime = 0
    Properties.viewportWidth = 0
    Properties.viewportHeight = 0
  }
}

export const appManager = new AppManager()
