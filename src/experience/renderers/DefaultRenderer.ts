import { RenderPass } from "postprocessing"
import { PerspectiveCamera, Scene } from "three"
import { Transition } from "../../types/Transition"
import { Properties } from "../../utils/properties"
import { RAFCollection } from "../../utils/RAFCollection"
import { ThreeUtils, Viewport } from "../common/ThreeUtils"

export class DefaultRenderer {
  // scene
  scene = new Scene()
  camera = new PerspectiveCamera(45, 1, 0.1, 200)

  // passes
  renderPass = new RenderPass(this.scene, this.camera)

  // html
  element: HTMLElement | null = null

  // variables
  containerId?: string
  transition: Transition | null = null
  viewport: Viewport

  /* ---------------------------------- core ---------------------------------- */
  load() {}

  setup() {
    // init camera
    this.camera.position.set(0, 0, 5)
    this.camera.updateProjectionMatrix()

    // setup viewport
    this.viewport = ThreeUtils.getCurrentViewport(this.camera)
  }

  buildHtml() {}

  buildScene() {}

  enable() {
    RAFCollection.add(this.update)
  }

  destroy() {
    RAFCollection.remove(this.update)
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  update(delta: number) {}

  resize(width: number, height: number) {
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    this.viewport = ThreeUtils.getCurrentViewport(this.camera)

    this.renderPass.setSize(width, height)
  }

  /* --------------------------------- private -------------------------------- */
  onEnter() {
    Properties.lenis.resize()
    Properties.lenis.scrollTo(0, { immediate: true })
    Properties.domScrollManager.resize()

    return new Promise<void>((resolve) => {
      Properties.loader.load(this.element).then(() => {
        if (!Properties.initialLoad) {
          this.buildHtml()
          this.enable()
        }
        Properties.initialLoad = false

        resolve()
      })
    })
  }

  transitionIn(): Promise<void> {
    return new Promise((resolve) => {
      resolve()
    })
  }

  onEnterCompleted() {
    // enable scroll
    Properties.routeManager.completeTransition()
    Properties.lenis.start()

    // update menu
  }

  onLeave() {
    // disable scroll
    Properties.lenis.stop()
  }

  transitionOut(): Promise<void> {
    return new Promise((resolve) => {
      resolve()
    })
  }

  onLeaveCompleted() {
    this.destroy()
  }

  /* --------------------------------- public --------------------------------- */
  constructor(containerId?: string) {
    this.containerId = containerId
    if (this.containerId) this.element = document.getElementById(this.containerId)

    this.viewport = ThreeUtils.getCurrentViewport(this.camera)
  }

  in() {
    if (this.containerId) this.element = document.getElementById(this.containerId)

    return new Promise<void>((resolve) => {
      this.onEnter().then(() => {
        const inFunction =
          this.transition && this.transition.transitionIn
            ? this.transition.transitionIn.bind(this)
            : this.transitionIn.bind(this)

        inFunction().then(() => {
          this.onEnterCompleted()

          resolve()
        })
      })
    })
  }

  out() {
    return new Promise<void>((resolve) => {
      this.onLeave()

      const outFunction =
        this.transition && this.transition.transitionOut
          ? this.transition.transitionOut.bind(this)
          : this.transitionOut.bind(this)

      outFunction().then(() => {
        this.onLeaveCompleted()

        resolve()
      })
    })
  }
}
