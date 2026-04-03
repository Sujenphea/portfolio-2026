import { OrthographicCamera, PerspectiveCamera, Vector3 } from "three"
import { Properties } from "../../utils/properties"

export type Viewport = {
  width: number
  height: number
  top: number
  left: number
  factor: number
  distance: number
  aspect: number
}

export class ThreeUtils {
  static position = new Vector3()

  static defaultTarget = new Vector3()

  static tempTarget = new Vector3()

  /**
   * Assumes that the canvas component has an id of 'canvas'
   */
  static getCurrentViewport(camera: PerspectiveCamera | OrthographicCamera, target = this.defaultTarget): Viewport {
    // get canvas bounds
    const canvasEl = document.getElementById("canvas") as HTMLCanvasElement
    const { width, height, top, left } = Properties.domScrollManager.getDomRange(canvasEl)

    const aspect = width / height

    this.tempTarget.copy(target as Vector3)
    const distance = camera.getWorldPosition(this.position).distanceTo(this.tempTarget)

    // orthographic camera
    if ((camera as OrthographicCamera).isOrthographicCamera === true) {
      return { width: width / camera.zoom, height: height / camera.zoom, top, left, factor: 1, distance, aspect }
    }

    // perspective camera
    const fov = ((camera as PerspectiveCamera).fov * Math.PI) / 180 // convert vertical fov to radians
    const h = 2 * Math.tan(fov / 2) * distance // visible height
    const w = h * (width / height)
    return { width: w, height: h, top, left, factor: width / w, distance, aspect }
  }
}
