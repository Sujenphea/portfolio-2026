/* eslint-disable @typescript-eslint/no-explicit-any */
import { Material, Object3D, RawShaderMaterial, ShaderMaterial, Texture } from "three"

export class SceneDisposer {
  resources = new Set()

  track(item: Object3D | Material | Texture) {
    if (!item || this.resources.has(item)) {
      return item
    }

    if (Array.isArray(item)) {
      item.forEach((e) => this.track(e))
      return item
    }

    if ((item as any).dispose || item instanceof Object3D) {
      this.resources.add(item)
    }

    if (item instanceof Object3D) {
      this.track((item as any).geometry)
      this.track((item as any).material)
      this.track((item as any).children)
    } else if (item instanceof Material) {
      Object.values(item).forEach((v) => {
        if (v instanceof Texture) {
          this.track(v)
        }
      })

      if (item instanceof ShaderMaterial || item instanceof RawShaderMaterial) {
        Object.values(item.uniforms).forEach((v) => {
          const obj = v.value
          if (obj instanceof Texture || Array.isArray(obj)) {
            this.track(v.value)
          }
        })
      }
    }

    return item
  }

  destroy() {
    this.resources.forEach((item) => {
      if ((item as any).parent) {
        ;(item as any).parent.remove(item)
      }
      if ((item as any).dispose) {
        ;(item as any).dispose()
      }
    })

    this.resources.clear()
  }
}
