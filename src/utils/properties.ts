import Lenis from "lenis"
import { EffectComposer } from "postprocessing"
import { Color, Vector2, WebGLRenderer } from "three"
import { DomScrollManager } from "../managers/DomScrollManager"
import { RouteManager } from "../managers/RouteManager"
import type { CursorManager } from "../components/Cursor/Cursor"
import { Loader } from "./loader"

export class Properties {
  static viewportWidth = 0
  static viewportHeight = 0
  static dpr = Math.min(2, window.devicePixelRatio) ?? 1

  // time
  static time = 0
  static deltaTime = 0
  static get ratio() {
    return Math.min(5, (this.deltaTime * 1e3) / 16.667)
  }

  // gl
  static gl: WebGLRenderer

  // uniforms
  static globalUniforms = {
    u_time: { value: 0 },
    u_deltaTime: { value: 0 },

    u_resolution: { value: new Vector2() },
    u_velocity: { value: 0 },

    fogNear: { value: 1 },
    fogFar: { value: 200 },
    fogColor: { value: new Color() },
  }

  // loader
  static loader = new Loader()
  static initialLoad = true

  // render
  static composer = new EffectComposer()

  // managers
  static domScrollManager: DomScrollManager
  static routeManager: RouteManager
  static lenis: Lenis
  static cursorManager: CursorManager | null = null
}
