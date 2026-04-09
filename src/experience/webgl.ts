import { NoToneMapping, SRGBColorSpace, WebGLRenderer } from "three"
import { Properties } from "../utils/properties"
import { FboHelper } from "./common/FBOHelper"
import { DefaultRenderer } from "./renderers/DefaultRenderer"
import { HomeRenderer } from "./renderers/HomeRenderer"

export class WebglEngine {
  gl: WebGLRenderer

  // renderers
  homeRenderer: HomeRenderer
  defaultRenderer: DefaultRenderer

  // passes

  // variables
  size = { width: 0, height: 0 }

  /* ---------------------------------- utils --------------------------------- */
  getRenderer(url: string) {
    let renderer

    if (url === "") {
      renderer = this.homeRenderer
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

    if (currPath === "") {
      this.homeRenderer.buildScene()
    }
  }

  animateInContent() {
    const currRenderer = this.getRenderer(Properties.routeManager.currPath ?? "")
    currRenderer.in()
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
    this.defaultRenderer = new DefaultRenderer()
  }
}
