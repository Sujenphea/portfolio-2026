import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  LinearFilter,
  Material,
  Mesh,
  NoBlending,
  OrthographicCamera,
  RawShaderMaterial,
  RenderTargetOptions,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  ShaderMaterialParameters,
  Texture,
  UnsignedByteType,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three"
import blitFrag from "../shaders/postprocessing/blitFrag.glsl"
import blitVert from "../shaders/postprocessing/blitVert.glsl"
import clearFrag from "../shaders/postprocessing/clearFrag.glsl"

/* -------------------------------------------------------------------------- */
/*                                    types                                   */
/* -------------------------------------------------------------------------- */
type ColorState = {
  autoClear: boolean
  autoClearColor: boolean
  autoClearStencil: boolean
  autoClearDepth: boolean
  clearColor: number
  clearAlpha: number
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class FboHelper {
  static gl: WebGLRenderer

  // tri
  static triGeom = new BufferGeometry()
  static triMesh = new Mesh()

  static scene = new Scene()
  static camera = new OrthographicCamera()

  // materials
  static copyMaterial: ShaderMaterial
  static clearMaterial: ShaderMaterial

  // prescision
  static precisionPrefix = ""

  static init(gl: WebGLRenderer) {
    this.gl = gl

    // init geometries
    this.triGeom.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.triGeom.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2))

    // init mesh
    this.triMesh.geometry = this.triGeom
    this.triMesh.frustumCulled = false
    this.scene.add(this.triMesh)
    this.camera.position.set(0, 0, 1)

    // get precision
    this.precisionPrefix = `precision ${this.gl.capabilities.precision} float;\n`

    // setup materials
    this.copyMaterial = new RawShaderMaterial({
      uniforms: { u_texture: { value: null } },
      vertexShader: this.precisionPrefix + blitVert,
      fragmentShader: this.precisionPrefix + blitFrag,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    })

    this.clearMaterial = new RawShaderMaterial({
      uniforms: { u_color: { value: new Vector4(1, 1, 1, 1) } },
      vertexShader: this.precisionPrefix + blitVert,
      fragmentShader: this.precisionPrefix + clearFrag,
      depthTest: !1,
      depthWrite: !1,
      blending: NoBlending,
    })
  }

  static render(material: Material, renderTarget: WebGLRenderTarget | null) {
    this.triMesh.material = material

    this.gl.setRenderTarget(renderTarget)
    this.gl.render(this.scene, this.camera)
    this.gl.setRenderTarget(null)
  }

  static copy(texture: Texture, renderTarget: WebGLRenderTarget | null) {
    if (!this.copyMaterial) {
      this.copyMaterial = new RawShaderMaterial({
        uniforms: { u_texture: { value: null } },
        vertexShader: this.precisionPrefix + blitVert,
        fragmentShader: this.precisionPrefix + blitFrag,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      })
    }

    this.copyMaterial.uniforms.u_texture.value = texture
    this.render(this.copyMaterial, renderTarget)
  }

  /* ---------------------------------- color --------------------------------- */
  static getColorState() {
    const color = new Color()
    this.gl.getClearColor(color)

    return {
      autoClear: this.gl.autoClear,
      autoClearColor: this.gl.autoClearColor,
      autoClearStencil: this.gl.autoClearStencil,
      autoClearDepth: this.gl.autoClearDepth,
      clearColor: color.getHex(),
      clearAlpha: this.gl.getClearAlpha(),
    }
  }

  static setColorState(state: ColorState) {
    if (!this.gl) {
      return
    }

    this.gl.setClearColor(state.clearColor, state.clearAlpha)
    this.gl.autoClear = state.autoClear
    this.gl.autoClearColor = state.autoClearColor
    this.gl.autoClearStencil = state.autoClearStencil
    this.gl.autoClearDepth = state.autoClearDepth
  }

  static clearColor(x: number, y: number, z: number, w: number, gl: WebGLRenderTarget) {
    if (this.clearMaterial) {
      this.clearMaterial.uniforms.u_color.value.set(x, y, z, w)
      this.render(this.clearMaterial, gl)
    }
  }

  /* ----------------------------- render targets ----------------------------- */
  static createRenderTarget(width: number, height: number, options?: RenderTargetOptions) {
    return new WebGLRenderTarget(width, height, {
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      magFilter: LinearFilter,
      minFilter: LinearFilter,
      type: UnsignedByteType,
      anisotropy: 0,
      colorSpace: SRGBColorSpace,
      // depthBuffer: false,
      stencilBuffer: false,
      ...options,
    })
  }

  /* -------------------------------- materials ------------------------------- */
  static createRawShaderMaterial(
    options: ShaderMaterialParameters & { vertexShaderPrefix?: string; fragmentShaderPrefix?: string }
  ) {
    const _options = {
      // depthTest: false,
      // depthWrite: false,
      // blending: NoBlending,
      vertexShader: blitVert,
      fragmentShader: blitFrag,
      ...options,
    }

    _options.vertexShader =
      (_options.vertexShaderPrefix !== undefined ? _options.vertexShaderPrefix : this.precisionPrefix) +
      _options.vertexShader

    _options.fragmentShader =
      (_options.fragmentShaderPrefix !== undefined ? _options.fragmentShaderPrefix : this.precisionPrefix) +
      _options.fragmentShader

    delete _options.vertexShaderPrefix
    delete _options.fragmentShaderPrefix

    return new RawShaderMaterial(_options)
  }
}
