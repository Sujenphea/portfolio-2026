import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Mesh, MeshBasicMaterial, PlaneGeometry } from "three"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import { DefaultRenderer } from "./DefaultRenderer"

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
    this.scene.add(new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ color: "red" })))

    // post update
    this.resize(Properties.viewportWidth, Properties.viewportHeight)
  }

  enable(): void {
    super.enable()

    Properties.composer.addPass(this.renderPass, 0)
    Properties.lenis.scrollTo(0, { immediate: true })
    Properties.lenis.stop()
  }

  destroy(): void {
    super.destroy()

    Properties.composer.removePass(this.renderPass)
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
