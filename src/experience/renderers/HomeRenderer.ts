import { Mesh, MeshBasicMaterial, PlaneGeometry } from "three"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import { DefaultRenderer } from "./DefaultRenderer"

export class HomeRenderer extends DefaultRenderer {
  // loads

  // components

  // scene
  sceneDisposer = new SceneDisposer()

  /* ---------------------------------- scene --------------------------------- */
  buildScene() {
    // init scene
    ///
    const mesh = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ color: "red" }))
    this.scene.add(mesh)
    ///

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

    this.sceneDisposer.destroy()
    Properties.composer.removePass(this.renderPass)
  }

  /* --------------------------------- public --------------------------------- */
  constructor(containerId?: string) {
    super(containerId)

    this.setup()
    this.load()

    this.update = this.update.bind(this)
  }
}
