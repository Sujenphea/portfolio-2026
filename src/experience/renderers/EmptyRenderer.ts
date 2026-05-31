import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import { DefaultRenderer } from "./DefaultRenderer"
import { prefersReducedMotion } from "../../utils/motion"

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class EmptyRenderer extends DefaultRenderer {
  // loads

  // components

  // scene
  sceneDisposer = new SceneDisposer()

  /* ---------------------------------- scene --------------------------------- */
  buildScene() {
    // init scene
    // this.scene.add(this.backgroundShader.buildScene())

    // post update
    this.resize(Properties.viewportWidth, Properties.viewportHeight)
  }

  enable(): void {
    super.enable()

    Properties.composer.addPass(this.renderPass, 0)
  }

  destroy(): void {
    super.destroy()

    Properties.composer.removePass(this.renderPass)
  }

  /* ------------------------------- transition ------------------------------- */
  transitionIn(): Promise<void> {
    const pageContainer = Properties.routeManager.domContainer
    gsap.killTweensOf(pageContainer)

    // reduced motion: land visible immediately (no tweened fade to freeze on)
    if (prefersReducedMotion()) {
      gsap.set(pageContainer, { autoAlpha: 1 })
      return Promise.resolve()
    }

    return new Promise((resolve) => {
      gsap.to(pageContainer, {
        autoAlpha: 1,
        duration: 0.5,
        ease: "power2.out",
        onComplete: resolve,
      })
    })
  }

  transitionOut(): Promise<void> {
    const pageContainer = Properties.routeManager.domContainer
    gsap.killTweensOf(pageContainer)

    return new Promise((resolve) => {
      gsap.to(pageContainer, {
        autoAlpha: 0,
        duration: 0.4,
        ease: "power2.in",
        onComplete: resolve,
      })
    })
  }

  resize(width: number, height: number): void {
    super.resize(width, height)

    // refresh Lenis + ScrollTrigger so scrub/trigger positions recalculate
    Properties.lenis?.resize()
    ScrollTrigger.refresh()
  }

  /* --------------------------------- public --------------------------------- */
  constructor(containerId?: string) {
    super(containerId)

    this.setup()
    this.load()

    this.update = this.update.bind(this)
  }
}
