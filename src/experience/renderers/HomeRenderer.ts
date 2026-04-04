import gsap from "gsap"
import { Mesh, PlaneGeometry, RawShaderMaterial, RepeatWrapping, ShaderMaterial, Texture, Vector2 } from "three"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import backgroundShaderFrag from "../shaders/backgroundShader/backgroundShaderFrag.glsl"
import backgroundShaderVert from "../shaders/backgroundShader/backgroundShaderVert.glsl"
import videoShaderFrag from "../shaders/videoShader/videoShaderFrag.glsl"
import videoShaderVert from "../shaders/videoShader/videoShaderVert.glsl"
import { DefaultRenderer } from "./DefaultRenderer"

/* -------------------------------------------------------------------------- */
/*                                 components                                 */
/* -------------------------------------------------------------------------- */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
class BackgroundShader {
  uniforms = {
    u_resolution: Properties.globalUniforms.u_resolution,
  }

  /* ---------------------------------- main ---------------------------------- */
  buildScene() {
    const material = new RawShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: backgroundShaderVert,
      fragmentShader: backgroundShaderFrag,
      depthWrite: false,
      depthTest: false,
    })

    const mesh = new Mesh(new PlaneGeometry(1, 1), material)
    mesh.frustumCulled = false
    mesh.renderOrder = -1

    return mesh
  }
}

class VideoShader {
  private _tween: gsap.core.Tween | null = null

  uniforms = {
    u_tVideo: { value: null as Texture | null },
    u_tGrassTile: { value: null as Texture | null },
    u_tNoiseNormal: { value: null as Texture | null },

    u_aspect: { value: new Vector2() },
    u_planeAspect: { value: new Vector2(5, 3.33) },
    u_time: Properties.globalUniforms.u_time,
    u_resolution: Properties.globalUniforms.u_resolution,
    u_progress: { value: 0 },
  }

  /* ---------------------------------- main ---------------------------------- */
  load() {
    Properties.loader.loadVideoTexture("/assets/0.mp4").then((tex) => {
      this.uniforms.u_tVideo.value = tex
      this.uniforms.u_aspect.value.set(tex.source.data.videoWidth, tex.source.data.videoHeight)

      // autoplay video
      const video = tex.source.data as HTMLVideoElement
      video.play()
    })

    Properties.loader
      .loadTexture("/assets/grass-tile-2.png", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
      .then((tex) => {
        this.uniforms.u_tGrassTile.value = tex
      })

    Properties.loader
      .loadTexture("/assets/noise-normal.png", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
      .then((tex) => {
        this.uniforms.u_tNoiseNormal.value = tex
      })
  }

  buildScene() {
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: videoShaderVert,
      fragmentShader: videoShaderFrag,
      transparent: true,
    })

    let mesh
    if (Properties.viewportWidth > 768) {
      mesh = new Mesh(new PlaneGeometry(5, 3.33, 128, 128), material)
      this.uniforms.u_planeAspect.value.set(5, 3.33)
    } else {
      mesh = new Mesh(new PlaneGeometry(2, 3, 128, 128), material)
      this.uniforms.u_planeAspect.value.set(2, 3)
    }

    return mesh
  }

  /** Animate paint-on reveal. Kills any in-flight tween for seamless next/prev. */
  paintIn(duration = 0.8) {
    this._tween?.kill()
    this._tween = gsap.to(this.uniforms.u_progress, {
      value: 1,
      duration,
      ease: "power2.out",
    })
    return this._tween
  }

  /** Animate paint-off hide. Kills any in-flight tween for seamless next/prev. */
  paintOut(duration = 0.6) {
    this._tween?.kill()
    this._tween = gsap.to(this.uniforms.u_progress, {
      value: 0,
      duration,
      ease: "power2.in",
    })
    return this._tween
  }

  /* --------------------------------- debug --------------------------------- */
  private _debugSlider: HTMLInputElement | null = null

  createDebugSlider() {
    if (this._debugSlider) return

    const slider = document.createElement("input")
    Object.assign(slider, { type: "range", min: "0", max: "1", step: "0.001", value: "0" })
    Object.assign(slider.style, {
      position: "fixed",
      bottom: "20px",
      left: "50%",
      transform: "translateX(-50%)",
      width: "300px",
      zIndex: "9999",
    })

    slider.addEventListener("input", () => {
      this._tween?.kill()
      this.uniforms.u_progress.value = parseFloat(slider.value)
    })

    document.body.appendChild(slider)
    this._debugSlider = slider
  }

  removeDebugSlider() {
    this._debugSlider?.remove()
    this._debugSlider = null
  }
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class HomeRenderer extends DefaultRenderer {
  // loads

  // components
  // backgroundShader: BackgroundShader
  videoShader: VideoShader

  // scene
  sceneDisposer = new SceneDisposer()

  /* ---------------------------------- scene --------------------------------- */
  setup(): void {
    super.setup()
  }

  load(): void {
    this.videoShader.load()
  }

  buildScene() {
    // init scene
    // this.scene.add(this.backgroundShader.buildScene())
    this.scene.add(this.videoShader.buildScene())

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

    // this.backgroundShader = new BackgroundShader()
    this.videoShader = new VideoShader()

    this.setup()
    this.load()

    this.update = this.update.bind(this)
  }
}
