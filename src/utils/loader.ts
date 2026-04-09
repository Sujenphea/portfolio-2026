import MinSignal from "min-signal"

const __DEV__ = import.meta.env.DEV
import {
  AudioListener,
  AudioLoader,
  BufferGeometry,
  ClampToEdgeWrapping,
  ColorSpace,
  FileLoader,
  Group,
  LinearFilter,
  MagnificationTextureFilter,
  Mapping,
  MinificationTextureFilter,
  NoColorSpace,
  PMREMGenerator,
  Texture,
  TextureLoader,
  Audio as ThreeAudio,
  VideoTexture,
  WebGLRenderer,
  Wrapping,
} from "three"
import {
  DRACOLoader,
  EXRLoader,
  Font,
  FontLoader,
  GLTF,
  GLTFLoader,
  KTX2Loader,
  OBJLoader,
  PLYLoader,
  RGBELoader,
} from "three/examples/jsm/Addons.js"

/** Default timeout for asset loading (30 seconds — allows for cold CDN starts) */
const DEFAULT_TIMEOUT_MS = 30000

export class Loader {
  // loaders
  textureLoader = new TextureLoader()
  ktx2Loader = new KTX2Loader()
  gltfLoader = new GLTFLoader()
  objLoader = new OBJLoader()
  plyLoader = new PLYLoader()
  fontLoader = new FontLoader()
  dracoLoader = new DRACOLoader()
  rgbeLoader = new RGBELoader()
  exrLoader = new EXRLoader()
  fileLoader = new FileLoader()
  pmremGenerator?: PMREMGenerator
  audioLoader?: AudioLoader

  // loaded
  gltfs: { [key: string]: Promise<GLTF> } = {}
  objs: { [key: string]: Promise<Group> } = {}
  plys: { [key: string]: Promise<BufferGeometry> } = {}
  textures: { [key: string]: Promise<Texture> } = {}
  ktxTextures: { [key: string]: Promise<Texture> } = {}
  videoTextures: { [key: string]: Promise<VideoTexture> } = {}
  videos: { [key: string]: Promise<HTMLVideoElement> } = {}
  fonts: { [key: string]: Promise<Font> } = {}
  envMaps: { [key: string]: Promise<Texture> } = {}
  exrTextures: { [key: string]: Promise<Texture> } = {}
  audios: { [key: string]: Promise<{ audio: ThreeAudio<GainNode>; el: HTMLAudioElement }> } = {}

  // functionality
  promisesToLoad: Promise<unknown>[] = []
  loaded: Promise<boolean> | boolean = false

  // props
  gl?: WebGLRenderer
  el?: HTMLElement

  // configuration
  private timeoutMs: number = DEFAULT_TIMEOUT_MS
  private failOnTimeout: boolean = import.meta.env?.DEV ?? false

  // emitters
  onProgress = new MinSignal()
  onBeforeResolve = new MinSignal()
  onAfterResolve = new MinSignal()
  onLoadAnimationComplete = new MinSignal()
  onTimeout = new MinSignal() // Fired when an asset times out

  // browser detection
  private isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent)

  /**
   * Set the timeout duration for asset loading
   * @param ms - Timeout in milliseconds (default: 10000)
   */
  setTimeout(ms: number): void {
    this.timeoutMs = ms
  }

  /**
   * Fail fast when a timeout occurs (useful in development).
   * @param shouldFail - If true, timed out assets will reject.
   */
  setFailOnTimeout(shouldFail: boolean): void {
    this.failOnTimeout = shouldFail
  }

  /**
   * Wrap a promise with a timeout
   * @param promise - Promise to wrap
   * @param context - Optional context for logging (e.g., element src)
   * @returns Promise that resolves with the original value or rejects on timeout
   */
  private withTimeout<T>(promise: Promise<T>, context?: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false
      const timeoutId = setTimeout(() => {
        if (settled) return
        settled = true
        const message = context ? `Asset load timeout: ${context}` : "Asset load timeout"
        if (__DEV__) console.warn(`[Loader] ${message}`)
        this.onTimeout.dispatch({ context, timeoutMs: this.timeoutMs })

        if (this.failOnTimeout) {
          reject(new Error(message))
          return
        }

        // Resolve instead of reject to not block other assets
        resolve(undefined as T)
      }, this.timeoutMs)

      promise
        .then((value) => {
          if (settled) return
          settled = true
          clearTimeout(timeoutId)
          resolve(value)
        })
        .catch((err) => {
          if (settled) return
          settled = true
          clearTimeout(timeoutId)
          reject(err)
        })
    })
  }

  /* --------------------------------- private -------------------------------- */
  private add(promise: Promise<unknown>) {
    this.promisesToLoad.push(promise)
    return promise
  }

  private createVideoLoadPromise<T>(el: HTMLVideoElement, resolveValue: T | (() => T)): Promise<T> {
    return new Promise<T>((resolve) => {
      const prevIsMuted = el.muted
      const getValue = () => (typeof resolveValue === "function" ? (resolveValue as () => T)() : resolveValue)

      // set initial properties
      el.muted = true
      el.crossOrigin = ""

      el.addEventListener(
        "loadeddata",
        () => {
          if (el.currentTime < 0.01) {
            el.currentTime = 0.05
          }

          el.addEventListener(
            "timeupdate",
            () => {
              resolve(getValue())
              el.currentTime = 0.05
              el.muted = prevIsMuted
            },
            { once: true }
          )
        },
        { once: true }
      )
      el.addEventListener("error", () => resolve(getValue()))

      // load second time to get thumbnail for ios
      el.addEventListener(
        "loadedmetadata",
        () => {
          if (this.isSafari) {
            el.load()
          }
        },
        { once: true }
      )

      // handle safari
      if (this.isSafari) {
        el.addEventListener("suspend", () => {
          window.addEventListener(
            "click",
            () => {
              if (el.currentTime < 0.01) {
                el.currentTime = 0.05
              }
              el.play()
            },
            { once: true }
          )
          resolve(getValue())
        })
      }

      // add data
      if (el.src === "" && el.dataset.src) {
        el.src = el.dataset.src
      }

      // start load
      el.load()
      el.play().catch((e) => {
        if (__DEV__) console.error(e)
        resolve(getValue())
      })
    })
  }

  /* --------------------------------- public --------------------------------- */
  addImage(el: HTMLImageElement) {
    if (!el.src) return

    const imagePromise = new Promise((resolve) => {
      if (el.complete && el.naturalWidth !== 0) {
        resolve(el)
      } else {
        el.addEventListener("load", () => resolve(el))
        el.addEventListener("error", () => resolve(el))
      }
    })

    return this.add(this.withTimeout(imagePromise, el.src || el.dataset.src))
  }

  addVideo(el: HTMLVideoElement) {
    el.muted = true
    el.loop = true
    el.playsInline = true
    el.autoplay = true

    const videoPromise = this.createVideoLoadPromise(el, undefined as void)
    this.add(this.withTimeout(videoPromise, el.src || el.dataset.src))
  }

  // uses addImage + addVideo
  addMedia() {
    const imgs = this.el?.querySelectorAll('img:not([lazy="full"]):not([loading="lazy"])') ?? []
    for (let i = 0; i < imgs.length; i += 1) {
      this.addImage(imgs[i] as HTMLImageElement)
    }

    const videos = this.el?.querySelectorAll("video") ?? []
    for (let i = 0; i < videos.length; i += 1) {
      this.addVideo(videos[i] as HTMLVideoElement)
    }
  }

  addFonts() {
    if (document.fonts) {
      this.add(document.fonts.ready)
    }
  }

  progressCallback(progress: number) {
    this.onProgress.dispatch(progress)
  }

  reset() {
    this.promisesToLoad = []
  }

  /* --------------------------------- public --------------------------------- */
  constructor(gl?: WebGLRenderer) {
    this.gl = gl

    // setup ktx2 loader
    if (this.gl) {
      this.ktx2Loader.detectSupport(this.gl)
    }
    this.ktx2Loader.setTranscoderPath("/basis/")

    // setup gltf
    this.dracoLoader.setDecoderPath("/draco/")
    this.gltfLoader.setDRACOLoader(this.dracoLoader)
  }

  load(el: HTMLElement | null = document.body) {
    this.el = el ?? document.body
    this.addMedia()
    this.addFonts()

    let completed = 0
    for (let i = 0; i < this.promisesToLoad.length; i += 1) {
      this.promisesToLoad[i].then(() => {
        completed += 1
        this.progressCallback((100 * completed) / this.promisesToLoad.length)
      })
    }

    this.loaded = new Promise<boolean>((resolve) => {
      Promise.all(this.promisesToLoad).then(() => {
        this.reset()

        this.onBeforeResolve.dispatch()
        resolve(true)
        this.onAfterResolve.dispatch()
      })
    })

    return this.loaded
  }

  loadTexture(
    url: string,
    options: {
      minFilter?: MinificationTextureFilter
      magFilter?: MagnificationTextureFilter
      wrapS?: Wrapping
      wrapT?: Wrapping
      flipY?: boolean
      colorSpace?: ColorSpace
      mapping?: Mapping
      generateMipmaps?: boolean
    } = {}
  ) {
    if (this.textures[url] !== undefined) {
      return this.textures[url]
    }

    this.textures[url] = this.add(
      new Promise((resolve, error) => {
        this.textureLoader.load(
          url,
          (_tex) => {
            const tex = _tex
            tex.minFilter = options.minFilter ?? LinearFilter
            tex.magFilter = options.magFilter ?? LinearFilter
            tex.wrapS = options.wrapS ?? ClampToEdgeWrapping
            tex.wrapT = options.wrapT ?? ClampToEdgeWrapping
            tex.flipY = options.flipY ?? false
            tex.colorSpace = options.colorSpace ?? NoColorSpace
            tex.generateMipmaps = options.generateMipmaps ?? tex.generateMipmaps
            if (options.mapping) tex.mapping = options.mapping
            tex.needsUpdate = true

            this.gl?.initTexture(tex)

            resolve(tex)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Texture>

    return this.textures[url]
  }

  loadVideoTexture(url: string) {
    if (this.videoTextures[url] !== undefined) {
      return this.videoTextures[url]
    }

    const el = document.createElement("video")
    el.crossOrigin = ""
    el.muted = true
    el.loop = true
    el.playsInline = true
    el.autoplay = true

    let width = 0
    let height = 0

    this.videoTextures[url] = this.add(
      new Promise<VideoTexture>((resolve) => {
        const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
        const prevIsMuted = el.muted

        // set initial properties
        el.muted = true
        el.crossOrigin = ""

        // Create texture and initialize
        const texture = new VideoTexture(el)
        this.gl?.initTexture(texture)

        const finalizeTexture = () => {
          el.pause()
          // el.load()

          texture.userData.video = el
          texture.userData.width = el.videoWidth || width
          texture.userData.height = el.videoHeight || height

          resolve(texture)
        }

        // Safari-specific fix: force reload after metadata
        el.addEventListener(
          "loadedmetadata",
          () => {
            if (isSafari) el.load()
          },
          { once: true }
        )

        // Finalize once video has loaded some data
        el.addEventListener(
          "loadeddata",
          () => {
            if (el.currentTime < 0.01) el.currentTime = 0.05

            el.addEventListener(
              "timeupdate",
              () => {
                el.currentTime = 0.05
                el.muted = prevIsMuted
                finalizeTexture()
              },
              { once: true }
            )
          },
          { once: true }
        )

        // Error fallback
        el.addEventListener("error", finalizeTexture)

        // Update dimensions on play
        el.onplaying = () => {
          width = el.videoWidth
          height = el.videoHeight
        }

        // Safari-specific suspend handler for user interaction
        if (isSafari) {
          el.addEventListener("suspend", () => {
            window.addEventListener(
              "click",
              () => {
                if (el.currentTime < 0.01) el.currentTime = 0.05
                el.play()
              },
              { once: true }
            )

            finalizeTexture()
          })
        }

        // Set source and begin loading
        el.src = url
        el.load()

        el.play().catch((e) => {
          if (__DEV__) console.error(e)
          finalizeTexture()
        })
      })
    ) as Promise<VideoTexture>

    return this.videoTextures[url]
  }

  loadKTX2Texture(
    url: string,
    options: {
      minFilter?: MinificationTextureFilter
      magFilter?: MagnificationTextureFilter
      wrapS?: Wrapping
      wrapT?: Wrapping
      flipY?: boolean
      colorSpace?: ColorSpace
      mapping?: Mapping
      generateMipmaps?: boolean
    } = {}
  ) {
    if (this.ktxTextures[url] !== undefined) {
      return this.ktxTextures[url]
    }

    // load
    this.ktxTextures[url] = this.add(
      new Promise((resolve, error) => {
        this.ktx2Loader.load(
          url,
          (_tex) => {
            const tex = _tex
            tex.minFilter = options.minFilter ?? LinearFilter
            tex.magFilter = options.magFilter ?? LinearFilter
            tex.wrapS = options.wrapS ?? ClampToEdgeWrapping
            tex.wrapT = options.wrapT ?? ClampToEdgeWrapping
            tex.flipY = options.flipY ?? false
            tex.generateMipmaps = options.generateMipmaps ?? tex.generateMipmaps
            if (options.mapping) tex.mapping = options.mapping
            tex.needsUpdate = true

            this.gl?.initTexture(tex)

            resolve(tex)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Texture>

    // return
    return this.ktxTextures[url]
  }

  loadVideo(el: HTMLVideoElement) {
    if (this.videos[el.src] !== undefined) {
      return this.videos[el.src]
    }

    el.muted = true
    el.loop = true
    el.playsInline = true
    el.autoplay = true

    const videoPromise = this.createVideoLoadPromise(el, () => el)
    this.videos[el.src] = this.add(
      this.withTimeout(videoPromise, el.src || el.dataset.src)
    ) as Promise<HTMLVideoElement>

    return this.videos[el.src]
  }

  loadGltf(url: string) {
    if (this.gltfs[url] !== undefined) {
      return this.gltfs[url]
    }

    // load
    this.gltfs[url] = this.add(
      new Promise((resolve, error) => {
        this.gltfLoader.load(
          url,
          (model) => {
            resolve(model)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<GLTF>

    return this.gltfs[url]
  }

  loadObj(url: string) {
    if (this.objs[url] !== undefined) {
      return this.objs[url]
    }

    // load
    this.objs[url] = this.add(
      new Promise((resolve, error) => {
        this.objLoader.load(
          url,
          (model) => {
            resolve(model)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Group>

    return this.objs[url]
  }

  loadPly(url: string) {
    if (this.plys[url] !== undefined) {
      return this.plys[url]
    }

    // load
    this.plys[url] = this.add(
      new Promise((resolve, error) => {
        this.plyLoader.load(
          url,
          (geometry) => {
            resolve(geometry)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<BufferGeometry>

    return this.plys[url]
  }

  loadFont(url: string) {
    if (this.fonts[url] !== undefined) {
      return this.fonts[url]
    }

    // load
    this.fonts[url] = this.add(
      new Promise((resolve, error) => {
        this.fontLoader.load(
          url,
          (model) => {
            resolve(model)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Font>

    return this.fonts[url]
  }

  loadEnvmap(url: string) {
    if (this.envMaps[url] !== undefined) {
      return this.envMaps[url]
    }

    if (!this.pmremGenerator && this.gl) {
      this.pmremGenerator = new PMREMGenerator(this.gl)
    }

    // load
    this.envMaps[url] = this.add(
      new Promise((resolve, error) => {
        this.rgbeLoader.load(
          url,
          (texture) => {
            const envMap = this.pmremGenerator!.fromEquirectangular(texture).texture
            resolve(envMap)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Texture>

    return this.envMaps[url]
  }

  loadExr(
    url: string,
    options: {
      minFilter?: MinificationTextureFilter
      magFilter?: MagnificationTextureFilter
      wrapS?: Wrapping
      wrapT?: Wrapping
      flipY?: boolean
      colorSpace?: ColorSpace
      mapping?: Mapping
      generateMipmaps?: boolean
    } = {}
  ) {
    if (this.exrTextures[url] !== undefined) {
      return this.exrTextures[url]
    }

    this.exrTextures[url] = this.add(
      new Promise((resolve, error) => {
        this.exrLoader.load(
          url,
          (_tex) => {
            const tex = _tex
            tex.minFilter = options.minFilter ?? LinearFilter
            tex.magFilter = options.magFilter ?? LinearFilter
            tex.wrapS = options.wrapS ?? ClampToEdgeWrapping
            tex.wrapT = options.wrapT ?? ClampToEdgeWrapping
            tex.flipY = options.flipY ?? false
            tex.colorSpace = options.colorSpace ?? NoColorSpace
            tex.generateMipmaps = options.generateMipmaps ?? tex.generateMipmaps
            if (options.mapping) tex.mapping = options.mapping
            tex.needsUpdate = true

            this.gl?.initTexture(tex)

            resolve(tex)
          },
          undefined,
          (err) => {
            if (__DEV__) console.error(err, url)
            error(err)
          }
        )
      })
    ) as Promise<Texture>

    return this.exrTextures[url]
  }

  // ref: https://github.com/mrdoob/three.js/blob/master/examples/webaudio_visualizer.html
  loadAudio(url: string) {
    if (this.audios[url] !== undefined) {
      return this.audios[url]
    }

    if (!this.audioLoader) {
      this.audioLoader = new AudioLoader()
    }

    const audioListener = new AudioListener()
    const audio = new ThreeAudio(audioListener)

    // load
    this.audios[url] = this.add(
      new Promise((resolve) => {
        // if (/(iPad|iPhone|iPod)/g.test(navigator.userAgent)) {
        // this.audioLoader!.load(url, (buffer) => {
        //   audio.setBuffer(buffer)
        //   audio.setVolume(1)
        //   audio.play()

        //   const source = audioListener.context.createBufferSource()
        //   source.connect(audioListener.context.destination)
        //   source.start()

        //   resolve(audio)
        // })
        // } else {
        const mediaElement = new Audio(url)
        mediaElement.load()

        audio.setMediaElementSource(mediaElement)
        resolve({ audio, el: mediaElement })
        // }
      })
    ) as Promise<{ audio: ThreeAudio<GainNode>; el: HTMLAudioElement }>

    return this.audios[url]
  }

  /**
   * Clean up and reset the loader
   */
  destroy(): void {
    this.reset()
    this.videos = {}
    this.onProgress = new MinSignal()
    this.onBeforeResolve = new MinSignal()
    this.onAfterResolve = new MinSignal()
    this.onLoadAnimationComplete = new MinSignal()
    this.onTimeout = new MinSignal()
  }
}
