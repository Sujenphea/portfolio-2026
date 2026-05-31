import { NoToneMapping, SRGBColorSpace, WebGLRenderer } from "three"
import { Properties } from "../utils/properties"
import { FboHelper } from "./common/FBOHelper"
import { CraftRenderer } from "./renderers/CraftRenderer"
import { EmptyRenderer } from "./renderers/EmptyRenderer"
import gsap from "gsap"
import { HomeRenderer } from "./renderers/HomeRenderer"
import { prefersReducedMotion } from "../utils/motion"

export class WebglEngine {
  gl: WebGLRenderer

  // renderers
  homeRenderer: HomeRenderer
  craftRenderer: CraftRenderer
  defaultRenderer: EmptyRenderer

  // passes

  // variables
  size = { width: 0, height: 0 }

  /* ---------------------------------- utils --------------------------------- */
  getRenderer(url: string) {
    let renderer

    if (url === "") {
      renderer = this.homeRenderer
    } else if (url === "craft") {
      renderer = this.craftRenderer
    } else {
      renderer = this.defaultRenderer
    }

    return renderer
  }

  /* --------------------------------- animate -------------------------------- */
  onInitialAssetsLoaded() {
    const currPath = Properties.routeManager.currPath ?? ""
    const currRenderer = this.getRenderer(currPath)
    currRenderer.enable()
    currRenderer.buildHtml()

    this.homeRenderer.buildScene()
  }

  animateInContent() {
    const currRenderer = this.getRenderer(Properties.routeManager.currPath ?? "")
    currRenderer.in()

    // animate nav in (shared across all pages)
    const navEl = document.querySelector<HTMLElement>("[data-main-nav]")
    const navBrandEl = document.querySelector<HTMLElement>("[data-main-nav-brand]")
    const navItemEls = Array.from(document.querySelectorAll<HTMLElement>("[data-main-nav-item]"))

    if (navEl) {
      // reduced motion: land in final layout, then a single opacity-only fade
      // (no transforms).
      if (prefersReducedMotion()) {
        gsap.set([navEl, navBrandEl, ...navItemEls].filter(Boolean), {
          clearProps: "transform",
          autoAlpha: 0,
        })
        gsap.to([navEl, navBrandEl, ...navItemEls].filter(Boolean), {
          autoAlpha: 1,
          duration: 0.35,
          ease: "power2.out",
        })
      } else {
        gsap.set(navEl, { autoAlpha: 0 })
        gsap.set([navBrandEl].filter(Boolean), { y: -16, autoAlpha: 0 })
        gsap.set(navItemEls, { y: -16, autoAlpha: 0 })

        // settles in last, in the hero's "last" beat with the supporting wave
        gsap.to(navEl, { autoAlpha: 1, duration: 0.01, delay: 2.55 })
        gsap.to(navBrandEl, { y: 0, autoAlpha: 1, duration: 0.7, ease: "power3.out", delay: 2.55 })
        gsap.to(navItemEls, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.06, ease: "power3.out", delay: 2.55 })
      }
    }
  }

  onPushRoute(url: string) {
    if (Properties.routeManager.currPath === url) {
      Properties.routeManager.completeTransition()
      return
    }

    const currRenderer = this.getRenderer(Properties.routeManager.currPath ?? "")
    const nextRenderer = this.getRenderer(url)

    // run transition
    ;(async () => {
      await currRenderer.out()

      await Properties.routeManager.navigateTo(url)

      await nextRenderer.in()

      Properties.routeManager.completeTransition()
    })()
  }

  /* -------------------------------- functions ------------------------------- */
  render(delta: number) {
    Properties.gl.autoClear = true

    Properties.composer.render(delta)
  }

  update(delta: number) {
    // render
    this.render(delta)
  }

  resize(width: number, height: number) {
    // update gl
    this.gl.setSize(width, height)
    Properties.composer.setSize(width, height)

    const currRenderer = this.getRenderer(Properties.routeManager.currPath ?? "")
    currRenderer.resize(width, height)
  }

  /* --------------------------------- public --------------------------------- */
  constructor() {
    // setup gl
    this.gl = new WebGLRenderer({
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
      premultipliedAlpha: false,
    })
    this.gl.outputColorSpace = SRGBColorSpace
    this.gl.toneMapping = NoToneMapping
    this.gl.setSize(window.innerWidth, window.innerHeight)

    this.gl.domElement.id = "canvas"
    this.gl.domElement.setAttribute("aria-hidden", "true")
    this.gl.domElement.style.position = "fixed"
    this.gl.domElement.style.left = "0px"
    this.gl.domElement.style.top = "0px"
    this.gl.domElement.style.pointerEvents = "none"
    this.gl.setPixelRatio(Properties.dpr)
    document.body.prepend(this.gl.domElement)

    // setup properties
    Properties.gl = this.gl
    Properties.loader.gl = this.gl
    Properties.loader.ktx2Loader.detectSupport(this.gl)

    FboHelper.init(this.gl)

    // setup passes
    Properties.composer.setRenderer(this.gl)

    // setup renderers
    this.homeRenderer = new HomeRenderer("home")
    this.craftRenderer = new CraftRenderer()
    this.defaultRenderer = new EmptyRenderer()
  }
}
