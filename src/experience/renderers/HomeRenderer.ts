import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import {
  DataTexture,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RawShaderMaterial,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
  Vector2,
  Vector3,
} from "three"
import { CraftSection } from "../../components/CraftSection"
import { HeroImageStack, HeroTitleCubes } from "../../components/HeroSection"
import { PricingSection } from "../../components/PricingSection"
import { WorkHoverPreview } from "../../components/WorkSection"
import { WORKS } from "../../constants/Works"
import { Properties } from "../../utils/properties"
import { SceneDisposer } from "../common/sceneDisposer"
import { Viewport } from "../common/ThreeUtils"
import backgroundShaderFrag from "../shaders/backgroundShader/backgroundShaderFrag.glsl"
import backgroundShaderVert from "../shaders/backgroundShader/backgroundShaderVert.glsl"
import videoShaderFrag from "../shaders/videoShader/videoShaderFrag.glsl"
import videoShaderVert from "../shaders/videoShader/videoShaderVert.glsl"
import { DefaultRenderer } from "./DefaultRenderer"

gsap.registerPlugin(SplitText, ScrollTrigger)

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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class VideoShader {
  _tween: gsap.core.Tween | null = null
  private _textures: Texture[] = []
  private _currentIndex = 0
  private _pendingIndex = -1

  // html
  el?: HTMLElement
  selectorContainer?: HTMLElement

  // components
  uniforms = {
    u_tCurr: { value: null as Texture | null },
    u_tNext: { value: null as Texture | null },
    u_tGrassTile: { value: null as Texture | null },
    u_tNoiseNormal: { value: null as Texture | null },

    u_aspectCurr: { value: new Vector2(1, 1) },
    u_aspectNext: { value: new Vector2(1, 1) },
    u_planeAspect: { value: new Vector2(5, 3.33) },
    u_time: Properties.globalUniforms.u_time,
    u_resolution: Properties.globalUniforms.u_resolution,
    u_progress: { value: 0 },

    u_edgeWidth: { value: 0.012 },
    u_edgeTileRepeat: { value: 47.0 },
    u_edgeColor: { value: new Vector3(1, 1, 1) },
    u_grainStrength: { value: 0.119 },
    u_colorShift: { value: new Vector2(0, 0) },
    u_paintColor: { value: new Vector3(1, 1, 1) },
    u_shadowStrength: { value: 0.62 },
    u_distortStrength: { value: 0.48 },
    u_bumpStrength: { value: 0.12 },
    u_cornerRadius: { value: 0.0 },
    u_globalOpacity: { value: 1.0 },
  }

  mesh: Mesh | null = null

  /* ---------------------------------- paint --------------------------------- */
  private getTexSize(tex: Texture): [number, number] {
    const src = tex.source.data as HTMLVideoElement | HTMLImageElement
    const w = "videoWidth" in src ? src.videoWidth : src.naturalWidth
    const h = "videoHeight" in src ? src.videoHeight : src.naturalHeight
    return [w, h]
  }

  private setCurrTexture(tex: Texture) {
    this.uniforms.u_tCurr.value = tex
    const [w, h] = this.getTexSize(tex)
    this.uniforms.u_aspectCurr.value.set(w, h)
  }

  private setNextTexture(tex: Texture) {
    this.uniforms.u_tNext.value = tex
    const [w, h] = this.getTexSize(tex)
    this.uniforms.u_aspectNext.value.set(w, h)
  }

  /** Switch to asset at index: paint over curr with next */
  selectAsset(index: number) {
    if (!this._textures[index]) return
    if (index === this._currentIndex && this._pendingIndex === -1) return

    // kill any in-flight tween and finalize
    if (this._tween) {
      this._tween.kill()
      this._tween = null

      // promote pending texture to current
      if (this._pendingIndex >= 0 && this._textures[this._pendingIndex]) {
        this._currentIndex = this._pendingIndex
        this.setCurrTexture(this._textures[this._pendingIndex])
      }
      this._pendingIndex = -1
      this.uniforms.u_progress.value = 0
    }

    // after finalization, check again
    if (index === this._currentIndex) return

    // pause old video
    const oldTex = this._textures[this._currentIndex]
    if (oldTex?.source.data instanceof HTMLVideoElement) {
      oldTex.source.data.pause()
    }

    // set next texture
    this.uniforms.u_progress.value = 0
    this._pendingIndex = index
    this.setNextTexture(this._textures[index])

    // play new video if needed
    const newSrc = this._textures[index].source.data
    if (newSrc instanceof HTMLVideoElement) {
      newSrc.play()
    }

    // animate progress 0→1 (curr → next)
    this._tween = gsap.to(this.uniforms.u_progress, {
      value: 1,
      duration: 1.3,
      ease: "power2.out",
      onComplete: () => {
        this._currentIndex = index
        this._pendingIndex = -1
        this.setCurrTexture(this._textures[index])
        this.uniforms.u_progress.value = 0
        this._tween = null
      },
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

    // ensure curr/next are different so slider has something to blend
    if (this._textures[0]) this.setCurrTexture(this._textures[0])
    if (this._textures[1]) this.setNextTexture(this._textures[1])

    slider.addEventListener("input", () => {
      // kill tween and null it so onComplete doesn't reset progress
      if (this._tween) {
        this._tween.kill()
        this._tween = null
      }
      this.uniforms.u_progress.value = parseFloat(slider.value)
    })

    document.body.appendChild(slider)
    this._debugSlider = slider
  }

  removeDebugSlider() {
    this._debugSlider?.remove()
    this._debugSlider = null
  }

  /* ---------------------------------- main ---------------------------------- */
  load() {
    // preload all assets (first is video, rest are images)
    WORKS.forEach((item, i) => {
      const url = item.url
      const isVideo = url.endsWith(".mp4")
      const promise = isVideo
        ? Properties.loader.loadVideoTexture(url)
        : Properties.loader.loadTexture(url, { flipY: true })

      promise.then((tex) => {
        this._textures[i] = tex

        if (isVideo) {
          const video = tex.source.data as HTMLVideoElement
          video.play()
        }

        // set first asset as default on both slots
        if (i === 0) {
          this.setCurrTexture(tex)
          this.setNextTexture(tex)
        }
      })
    })

    Properties.loader
      .loadTexture("/assets/grass-tile-2.webp", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
      .then((tex) => {
        this.uniforms.u_tGrassTile.value = tex
      })

    Properties.loader
      .loadTexture("/assets/noise-normal.webp", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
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

    // start with 1x1 plane, will be resized to match DOM element
    this.mesh = new Mesh(new PlaneGeometry(1, 1, 128, 128), material)
    this.uniforms.u_planeAspect.value.set(1, 1)

    return this.mesh
  }

  buildHtml(el: HTMLElement) {
    this.el = el
  }

  /** Update mesh size on resize */
  resize(viewport: Viewport) {
    if (!this.mesh || !this.el) return

    const rect = Properties.domScrollManager.getDomRange(this.el, true)
    const f = viewport.factor

    const w = rect.width / f
    const h = rect.height / f
    this.uniforms.u_planeAspect.value.set(w, h)
    this.mesh.scale.set(w, h, 1)
  }

  /** Sync mesh position to the DOM element each frame */
  update(viewport: Viewport) {
    if (!this.mesh || !this.el) return

    const rect = Properties.domScrollManager.getDomRange(this.el)
    const f = viewport.factor

    const x = (rect.left + rect.width * 0.5 - Properties.viewportWidth * 0.5) / f
    const y = -(rect.top - Properties.lenis.scroll + rect.height * 0.5 - Properties.viewportHeight * 0.5) / f
    this.mesh.position.set(x, y, 0)
  }

  destroy() {}
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class HeroShader {
  // html
  el?: HTMLElement
  private _emptyTexture: Texture | null = null
  private _heroTexture: Texture | null = null
  private _introTween: gsap.core.Tween | null = null

  // components
  uniforms = {
    u_tCurr: { value: null as Texture | null },
    u_tNext: { value: null as Texture | null },
    u_tGrassTile: { value: null as Texture | null },
    u_tNoiseNormal: { value: null as Texture | null },
    u_aspectCurr: { value: new Vector2(1, 1) },
    u_aspectNext: { value: new Vector2(1, 1) },
    u_planeAspect: { value: new Vector2(1, 1) },
    u_time: Properties.globalUniforms.u_time,
    u_resolution: Properties.globalUniforms.u_resolution,
    u_progress: { value: 0 },

    u_edgeWidth: { value: 0.012 },
    u_edgeTileRepeat: { value: 47.0 },
    u_edgeColor: { value: new Vector3(1, 1, 1) },
    u_grainStrength: { value: 0.053 },
    u_colorShift: { value: new Vector2(0, 0) },
    u_paintColor: { value: new Vector3(1, 1, 1) },
    u_shadowStrength: { value: 0.35 },
    u_distortStrength: { value: 0.02 },
    u_bumpStrength: { value: 1 },
    u_cornerRadius: { value: 0.0 },
    u_globalOpacity: { value: 1.0 },
  }

  mesh: Mesh | null = null

  private ensureEmptyTexture() {
    if (this._emptyTexture) return this._emptyTexture

    const texture = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat, UnsignedByteType)
    texture.needsUpdate = true

    this._emptyTexture = texture
    return texture
  }

  /* ---------------------------------- main ---------------------------------- */
  load() {
    const emptyTexture = this.ensureEmptyTexture()
    this.uniforms.u_tCurr.value = emptyTexture
    this.uniforms.u_aspectCurr.value.set(1, 1)
    this.uniforms.u_progress.value = 0

    Properties.loader.loadTexture("/assets/hero/bg.webp", { flipY: true }).then((tex) => {
      this._heroTexture = tex
      this.uniforms.u_tNext.value = tex
      const w = (tex.source.data as HTMLImageElement).naturalWidth
      const h = (tex.source.data as HTMLImageElement).naturalHeight
      this.uniforms.u_aspectNext.value.set(w, h)
    })

    Properties.loader
      .loadTexture("/assets/grass-tile-2.webp", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
      .then((tex) => {
        this.uniforms.u_tGrassTile.value = tex
      })

    Properties.loader
      .loadTexture("/assets/noise-normal.webp", { wrapS: RepeatWrapping, wrapT: RepeatWrapping })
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

    this.mesh = new Mesh(new PlaneGeometry(1, 1, 128, 128), material)
    return this.mesh
  }

  buildHtml(el: HTMLElement) {
    this.el = el
  }

  animateIn() {
    if (!this._heroTexture) return null

    this._introTween?.kill()
    this.uniforms.u_tCurr.value = this.ensureEmptyTexture()
    this.uniforms.u_aspectCurr.value.set(1, 1)
    this.uniforms.u_tNext.value = this._heroTexture
    this.uniforms.u_progress.value = 0

    this._introTween = gsap.to(this.uniforms.u_progress, {
      value: 1,
      duration: 2,
      ease: "power2.out",
      onComplete: () => {
        if (!this._heroTexture) return

        this.uniforms.u_tCurr.value = this._heroTexture
        this.uniforms.u_aspectCurr.value.copy(this.uniforms.u_aspectNext.value)
        this.uniforms.u_progress.value = 0
        this._introTween = null
      },
    })

    return this._introTween
  }

  resize(viewport: Viewport) {
    if (!this.mesh || !this.el) return

    const rect = Properties.domScrollManager.getDomRange(this.el, true)
    const f = viewport.factor

    const w = rect.width / f
    const h = rect.height / f
    this.uniforms.u_planeAspect.value.set(w, h)
    this.mesh.scale.set(w, h, 1)
  }

  update(viewport: Viewport) {
    if (!this.mesh || !this.el) return

    const rect = Properties.domScrollManager.getDomRange(this.el)
    const f = viewport.factor

    const x = (rect.left + rect.width * 0.5 - Properties.viewportWidth * 0.5) / f
    const y = -(rect.top - Properties.lenis.scroll + rect.height * 0.5 - Properties.viewportHeight * 0.5) / f
    this.mesh.position.set(x, y, 0)
  }

  destroy() {
    this._introTween?.kill()
    this._introTween = null
  }
}

/* -------------------------------------------------------------------------- */
/*                                  sections                                  */
/* -------------------------------------------------------------------------- */
class Work {
  // html
  sectionEl?: HTMLElement
  selectorContainer?: HTMLElement

  // variables
  prevActive = 0

  // components
  private _hoverPreview?: WorkHoverPreview

  /* ---------------------------------- main ---------------------------------- */
  // constructor() {}

  load() {}

  buildScene() {}

  buildHtml(sectionEl: HTMLElement) {
    this.destroy()

    this.sectionEl = sectionEl

    this._hoverPreview = new WorkHoverPreview(sectionEl)
    this._hoverPreview.init()
  }

  /** Update mesh size on resize */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  resize(viewport: Viewport) {}

  /** Sync mesh position to the DOM element each frame */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  update(viewport: Viewport) {}

  destroy() {
    this._hoverPreview?.destroy()
    this._hoverPreview = undefined
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class Archives {
  private _titleSplit: SplitText | null = null
  private _tl: gsap.core.Timeline | null = null
  private _trigger: ScrollTrigger | null = null
  private _itemTriggers: ScrollTrigger[] = []
  private _tooltip: HTMLDivElement | null = null
  private _typewriterInterval: ReturnType<typeof setInterval> | null = null
  private _listContainer: HTMLElement | null = null

  private text = "selected study"

  /* --------------------------------- tooltip -------------------------------- */
  private startTypewriter() {
    if (!this._tooltip) return
    this._tooltip.textContent = ""

    let i = 0
    this._typewriterInterval = setInterval(() => {
      if (!this._tooltip || i >= this.text.length) {
        if (this._typewriterInterval) clearInterval(this._typewriterInterval)
        this._typewriterInterval = null
        return
      }
      this._tooltip.textContent += this.text[i]
      i++
    }, 40)
  }

  private stopTypewriter() {
    if (this._typewriterInterval) {
      clearInterval(this._typewriterInterval)
      this._typewriterInterval = null
    }
  }

  private onMouseMove = (e: MouseEvent) => {
    if (!this._tooltip) return
    this._tooltip.style.left = `${e.clientX + 16}px`
    this._tooltip.style.top = `${e.clientY + 16}px`
  }

  private onMouseEnter = (e: MouseEvent) => {
    const item = (e.target as HTMLElement).closest("[data-archive-item]") as HTMLElement | null
    if (!item || !this._tooltip) return

    this.stopTypewriter()
    this._tooltip.style.opacity = "1"
    this._tooltip.style.transform = "translateY(0)"
    this.startTypewriter()
  }

  private onMouseLeave = () => {
    if (!this._tooltip) return
    this.stopTypewriter()
    this._tooltip.textContent = ""
    this._tooltip.style.opacity = "0"
    this._tooltip.style.transform = "translateY(4px)"
  }

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    const titleEl = section.querySelector<HTMLElement>("[data-archive-title]")
    if (!titleEl) return

    // split title by lines
    this._titleSplit = new SplitText(titleEl, { type: "lines", autoSplit: true })

    // set initial state
    gsap.set(this._titleSplit.lines, { yPercent: 110, opacity: 0 })

    // animate title in on scroll
    this._tl = gsap.timeline({
      scrollTrigger: {
        trigger: titleEl,
        start: "top 85%",
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })

    this._tl.to(this._titleSplit.lines, { yPercent: 0, opacity: 1, duration: 0.8, ease: "power3.out", stagger: 0.1 })

    this._trigger = this._tl.scrollTrigger as ScrollTrigger

    // animate each list item
    const items = section.querySelectorAll<HTMLElement>("[data-archive-item]")
    items.forEach((item, i) => {
      gsap.set(item, { opacity: 0, y: 30 })

      const trigger = ScrollTrigger.create({
        trigger: item,
        start: "top 90%",
        scroller: Properties.lenis?.options?.wrapper || undefined,
        onEnter: () => {
          gsap.to(item, {
            opacity: 1,
            y: 0,
            duration: 0.6,
            delay: i * 0.05,
            ease: "power3.out",
          })
        },
        once: true,
      })

      this._itemTriggers.push(trigger)
    })

    // hover tooltip
    this._tooltip = section.querySelector("[data-archive-tooltip]")
    this._listContainer = items[0]?.parentElement ?? null
    if (this._listContainer) {
      this._listContainer.addEventListener("mousemove", this.onMouseMove)
      this._listContainer.addEventListener("mouseover", this.onMouseEnter)
      this._listContainer.addEventListener("mouseout", this.onMouseLeave)
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  resize(_viewport: Viewport) {}

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  update(_viewport: Viewport) {}

  destroy() {
    this._itemTriggers.forEach((t) => t.kill())
    this._trigger?.kill()
    this._tl?.kill()
    this._titleSplit?.revert()
    this.stopTypewriter()

    if (this._listContainer) {
      this._listContainer.removeEventListener("mousemove", this.onMouseMove)
      this._listContainer.removeEventListener("mouseover", this.onMouseEnter)
      this._listContainer.removeEventListener("mouseout", this.onMouseLeave)
    }
    this._tooltip?.remove()
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class About {
  private _mm: gsap.MatchMedia | null = null
  private _typeTrigger: ScrollTrigger | null = null
  private _typeTl: gsap.core.Timeline | null = null
  private _subtitleSplit: SplitText | null = null
  private _bodySplit: SplitText | null = null

  /* ---------------------------------- utils --------------------------------- */
  private animateTypewriter() {
    this._typeTl = gsap.timeline()

    this._typeTl.to(this._subtitleSplit!.chars, { opacity: 1, duration: 0.03, stagger: 0.04, ease: "none" })
    this._typeTl.to(this._bodySplit!.chars, { opacity: 1, duration: 0.03, stagger: 0.02, ease: "none" }, "+=0.2")
  }

  private createScrubTimeline(
    section: HTMLElement,
    letterEl: HTMLElement,
    envEls: HTMLElement[],
    values: {
      letterFrom: number
      letterMid: number
      letterEnd: number
      clipFrom: number
      clipMid: number
      envY: number
    }
  ) {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: "top 20%",
        end: "bottom 100%",
        scrub: true,
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })

    tl.fromTo(
      letterEl,
      { y: values.letterFrom, clipPath: `inset(0 0 ${values.clipFrom}px 0)` },
      { y: values.letterMid, clipPath: `inset(0 0 ${values.clipMid}px 0)`, duration: 0.7, ease: "power1.out" }
    )
    tl.fromTo(envEls, { y: 0 }, { y: values.envY, duration: 0.5, ease: "power1.in" }, 0.2)
    tl.to(letterEl, { y: values.letterEnd, duration: 0.4, ease: "none" })
    tl.to(envEls, { y: 0, duration: 0.4, ease: "none" }, "<")

    return tl
  }

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    const letterEl = section.querySelector<HTMLElement>("[data-about-letter]")
    const subtitleEl = section.querySelector<HTMLElement>("[data-about-subtitle]")
    const bodyEl = section.querySelector<HTMLElement>("[data-about-body]")
    if (!subtitleEl || !bodyEl) return

    // scrub with matchMedia for responsive values
    if (letterEl) {
      const envEls = [
        section.querySelector<HTMLElement>("[data-about-top]"),
        section.querySelector<HTMLElement>("[data-about-bottom-bg]"),
        section.querySelector<HTMLElement>("[data-about-bottom]"),
      ].filter(Boolean) as HTMLElement[]

      this._mm = gsap.matchMedia()

      // mobile (< 768px)
      this._mm.add("(max-width: 767px)", () => {
        return this.createScrubTimeline(section, letterEl, envEls, {
          letterFrom: 120,
          letterMid: 50,
          letterEnd: -40,
          clipFrom: 120,
          clipMid: 50,
          envY: 80,
        })
      })

      // tablet (768px – 1023px)
      this._mm.add("(min-width: 768px) and (max-width: 1023px)", () => {
        return this.createScrubTimeline(section, letterEl, envEls, {
          letterFrom: 170,
          letterMid: 70,
          letterEnd: -70,
          clipFrom: 170,
          clipMid: 70,
          envY: 140,
        })
      })

      // desktop (≥ 1024px)
      this._mm.add("(min-width: 1024px)", () => {
        return this.createScrubTimeline(section, letterEl, envEls, {
          letterFrom: 230,
          letterMid: 100,
          letterEnd: -100,
          clipFrom: 230,
          clipMid: 100,
          envY: 200,
        })
      })
    }

    // typewriter: split chars, reveal on scroll
    this._subtitleSplit = new SplitText(subtitleEl, { type: "words,chars", autoSplit: true })
    this._bodySplit = new SplitText(bodyEl, { type: "words,chars", autoSplit: true })

    gsap.set([...this._subtitleSplit.chars, ...this._bodySplit.chars], { opacity: 0 })

    this._typeTrigger = ScrollTrigger.create({
      trigger: section,
      start: "top 40%",
      scroller: Properties.lenis?.options?.wrapper || undefined,
      onEnter: () => this.animateTypewriter(),
      once: true,
    })
  }

  destroy() {
    this._mm?.revert()
    this._typeTl?.kill()
    this._typeTrigger?.kill()
    this._subtitleSplit?.revert()
    this._bodySplit?.revert()
  }
}

class Services {
  private _trigger: ScrollTrigger | null = null
  private _titles: HTMLElement[] = []
  private _descriptions: HTMLElement[] = []
  private _titleCenters: number[] = []
  private _activeIndex = -1
  private _reducedMotion = false

  private static readonly INACTIVE_OPACITY = 0.2
  private static readonly ACTIVE_OPACITY = 1.0
  private static readonly DESC_X = 32
  private static readonly TITLE_FADE_DURATION = 0.4
  private static readonly DESC_ENTER_DURATION = 0.55
  private static readonly DESC_EXIT_DURATION = 0.3

  /* -------------------------------- functions ------------------------------- */
  private cachePositions() {
    const scroll = Properties.lenis?.scroll ?? window.scrollY
    this._titleCenters = this._titles.map((t) => {
      const rect = t.getBoundingClientRect()
      return rect.top + scroll + rect.height / 2
    })
  }

  private computeActiveIndex(): number {
    const scroll = Properties.lenis?.scroll ?? window.scrollY
    const viewportCenter = scroll + Properties.viewportHeight / 2

    let minDist = Infinity
    let idx = 0
    for (let i = 0; i < this._titleCenters.length; i++) {
      const dist = Math.abs(this._titleCenters[i] - viewportCenter)
      if (dist < minDist) {
        minDist = dist
        idx = i
      }
    }
    return idx
  }

  private setActiveIndex(nextIdx: number) {
    if (nextIdx === this._activeIndex) return

    const prevIdx = this._activeIndex
    this._activeIndex = nextIdx

    // titles: tween prev → inactive, next → active
    if (prevIdx >= 0 && this._titles[prevIdx]) {
      gsap.to(this._titles[prevIdx], {
        opacity: Services.INACTIVE_OPACITY,
        duration: Services.TITLE_FADE_DURATION,
        ease: "power2.out",
        overwrite: "auto",
      })
    }
    if (this._titles[nextIdx]) {
      gsap.to(this._titles[nextIdx], {
        opacity: Services.ACTIVE_OPACITY,
        duration: Services.TITLE_FADE_DURATION,
        ease: "power2.out",
        overwrite: "auto",
      })
    }

    // descriptions: exit previous (x out + fade), enter next (x in + fade)
    const directionDown = prevIdx === -1 || nextIdx > prevIdx
    const exitX = this._reducedMotion ? 0 : directionDown ? Services.DESC_X : -Services.DESC_X
    const enterFromX = this._reducedMotion ? 0 : directionDown ? -Services.DESC_X : Services.DESC_X

    if (prevIdx >= 0 && this._descriptions[prevIdx]) {
      gsap.timeline().to(this._descriptions[prevIdx], {
        opacity: 0,
        x: exitX,
        scale: 0.8,
        duration: Services.DESC_EXIT_DURATION,
        ease: "power2.out",
        overwrite: "auto",
      })
    }
    if (this._descriptions[nextIdx]) {
      gsap.fromTo(
        this._descriptions[nextIdx],
        { opacity: 0, scale: 1, x: enterFromX },
        {
          opacity: 1,
          x: 0,
          scale: 1,
          duration: Services.DESC_ENTER_DURATION,
          ease: "power2.out",
          overwrite: "auto",
        }
      )
    }
  }

  private onUpdate = () => {
    this.setActiveIndex(this.computeActiveIndex())
  }

  private clearStyles() {
    for (const t of this._titles) {
      gsap.killTweensOf(t)
      t.style.opacity = ""
      t.style.transform = ""
    }
    for (const d of this._descriptions) {
      gsap.killTweensOf(d)
      d.style.opacity = ""
      d.style.transform = ""
    }
    this._activeIndex = -1
  }

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    this._titles = Array.from(section.querySelectorAll<HTMLElement>("[data-services-title]"))
    this._descriptions = Array.from(section.querySelectorAll<HTMLElement>("[data-services-description]"))
    if (this._titles.length === 0) return

    this._reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    this.cachePositions()

    // initial state: all titles inactive, all descriptions hidden
    gsap.set(this._titles, { opacity: Services.INACTIVE_OPACITY })
    if (this._descriptions.length) gsap.set(this._descriptions, { opacity: 0, x: 0 })

    this._trigger = ScrollTrigger.create({
      trigger: section,
      start: "top bottom",
      end: "bottom top",
      scroller: Properties.lenis?.options?.wrapper || undefined,
      onUpdate: this.onUpdate,
      onRefresh: () => {
        this.cachePositions()
        this.onUpdate()
      },
    })

    this.onUpdate()
  }

  destroy() {
    this._trigger?.kill()
    this._trigger = null
    this.clearStyles()
    this._titles = []
    this._descriptions = []
    this._titleCenters = []
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class TechStack {
  private _titleSplit: SplitText | null = null
  private _titleTrigger: ScrollTrigger | null = null
  private _itemTriggers: ScrollTrigger[] = []
  private _items: { el: HTMLElement; top: HTMLElement; bottom: HTMLElement; tween: gsap.core.Timeline | null }[] = []
  private _listContainer: HTMLElement | null = null

  /* ---------------------------------- utils --------------------------------- */
  private onMouseEnter = (e: Event) => {
    const item = (e.target as HTMLElement).closest("[data-tech-item]") as HTMLElement | null
    if (!item) return

    const entry = this._items.find((i) => i.el === item)
    if (!entry) return

    entry.tween?.kill()
    entry.tween = gsap.timeline()

    // top half slides up + clips away
    entry.tween.to(entry.top, {
      yPercent: -100,
      clipPath: "inset(0 0 100% 0)",
      duration: 0.4,
      ease: "power3.in",
    })

    // bottom half slides down + clips away
    entry.tween.to(entry.bottom, { yPercent: 100, clipPath: "inset(100% 0 0 0)", duration: 0.4, ease: "power3.in" }, 0)
  }

  private onMouseLeave = (e: Event) => {
    const item = (e.target as HTMLElement).closest("[data-tech-item]") as HTMLElement | null
    if (!item) return

    const entry = this._items.find((i) => i.el === item)
    if (!entry) return

    entry.tween?.kill()
    entry.tween = gsap.timeline()

    // top half slides back
    entry.tween.to(entry.top, {
      yPercent: 0,
      clipPath: "inset(-1px -1px calc(50% - 1px) -1px)",
      duration: 0.4,
      ease: "power3.out",
    })

    // bottom half slides back
    entry.tween.to(
      entry.bottom,
      {
        yPercent: 0,
        clipPath: "inset(calc(50% - 1px) -1px -1px -1px)",
        duration: 0.4,
        ease: "power3.out",
      },
      0
    )
  }

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    // title: split by lines, animate in
    const titleEl = section.querySelector<HTMLElement>("[data-tech-title]")
    if (titleEl) {
      this._titleSplit = new SplitText(titleEl, { type: "lines", autoSplit: true })
      gsap.set(this._titleSplit.lines, { yPercent: 110, opacity: 0 })

      gsap.to(this._titleSplit.lines, {
        yPercent: 0,
        opacity: 1,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.1,
        scrollTrigger: {
          trigger: titleEl,
          start: "top 85%",
          scroller: Properties.lenis?.options?.wrapper || undefined,
        },
      })
    }

    // items: scroll appear + hover splits outer halves to reveal inner
    const items = section.querySelectorAll<HTMLElement>("[data-tech-item]")
    items.forEach((item, i) => {
      const outerTop = item.querySelector<HTMLElement>("[data-tech-outer-top]")
      const outerBottom = item.querySelector<HTMLElement>("[data-tech-outer-bottom]")
      if (!outerTop || !outerBottom) return

      this._items.push({ el: item, top: outerTop, bottom: outerBottom, tween: null })

      // scroll-triggered fade-up appearance
      gsap.set(item, { opacity: 0, y: 30 })

      const trigger = ScrollTrigger.create({
        trigger: item,
        start: "top 90%",
        scroller: Properties.lenis?.options?.wrapper || undefined,
        onEnter: () => {
          gsap.to(item, {
            opacity: 1,
            y: 0,
            duration: 0.6,
            delay: i * 0.05,
            ease: "power3.out",
          })
        },
        once: true,
      })

      this._itemTriggers.push(trigger)
    })

    // event delegation on parent
    this._listContainer = items[0]?.parentElement ?? null
    if (this._listContainer) {
      this._listContainer.addEventListener("mouseenter", this.onMouseEnter, true)
      this._listContainer.addEventListener("mouseleave", this.onMouseLeave, true)
    }
  }

  destroy() {
    if (this._listContainer) {
      this._listContainer.removeEventListener("mouseenter", this.onMouseEnter, true)
      this._listContainer.removeEventListener("mouseleave", this.onMouseLeave, true)
    }
    this._itemTriggers.forEach((t) => t.kill())
    this._titleSplit?.revert()
    this._titleTrigger?.kill()
  }
}

class Blog {
  private _titleSplit: SplitText | null = null
  private _descSplit: SplitText | null = null
  private _tl: gsap.core.Timeline | null = null
  private _trigger: ScrollTrigger | null = null
  private _noteTriggers: ScrollTrigger[] = []
  private _notes: HTMLElement[] = []
  private _noteParallax: { el: HTMLElement; factor: number }[] = []
  private _noteEnter: ((e: Event) => void) | null = null
  private _noteLeave: ((e: Event) => void) | null = null
  private _parallaxTrigger: ScrollTrigger | null = null

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    const titleEl = section.querySelector<HTMLElement>("[data-blog-title]")
    const descEl = section.querySelector<HTMLElement>("[data-blog-desc]")

    // title: split by lines, animate in
    if (titleEl) {
      this._titleSplit = new SplitText(titleEl, { type: "lines", autoSplit: true })
      gsap.set(this._titleSplit.lines, { yPercent: 120, opacity: 0 })
    }

    // description: split by lines, animate in
    if (descEl) {
      this._descSplit = new SplitText(descEl, { type: "lines", autoSplit: true })
      gsap.set(this._descSplit.lines, { yPercent: 100, opacity: 0 })
    }

    // animate title + desc on scroll
    this._tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: "top 60%",
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })

    if (this._titleSplit) {
      this._tl.to(this._titleSplit.lines, {
        yPercent: 0,
        opacity: 1,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.1,
      })
    }

    if (this._descSplit) {
      this._tl.to(
        this._descSplit.lines,
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.6,
          ease: "power3.out",
          stagger: 0.08,
        },
        "-=0.4"
      )
    }

    this._trigger = this._tl.scrollTrigger as ScrollTrigger

    /* ------------------------------ notes setup ------------------------------ */
    this._notes = Array.from(section.querySelectorAll<HTMLElement>("[data-blog-note]"))
    const parallaxWrappers = Array.from(section.querySelectorAll<HTMLElement>("[data-blog-note-parallax]"))

    if (this._notes.length === 0) return

    // varied factor per card so they drift at slightly different rates
    const factors = [0.06, -0.08, 0.05, -0.06, 0.07]
    this._noteParallax = parallaxWrappers.map((el, i) => ({ el, factor: factors[i % factors.length] }))

    // 1. quiet rise + stagger entrance
    gsap.set(this._notes, { y: 24, opacity: 0 })
    gsap.to(this._notes, {
      y: 0,
      opacity: 1,
      duration: 0.7,
      ease: "power3.out",
      stagger: 0.06,
      scrollTrigger: {
        trigger: section,
        start: "top 50%",
        toggleActions: "play none none reverse",
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })
  }

  destroy() {
    this._tl?.kill()
    this._trigger?.kill()
    this._noteTriggers.forEach((t) => t.kill())
    this._noteTriggers = []
    this._parallaxTrigger = null
    this._titleSplit?.revert()
    this._descSplit?.revert()

    if (this._noteEnter && this._noteLeave) {
      for (const card of this._notes) {
        card.removeEventListener("mouseenter", this._noteEnter as EventListener)
        card.removeEventListener("mouseleave", this._noteLeave as EventListener)
      }
    }
    this._noteEnter = null
    this._noteLeave = null

    if (this._notes.length) gsap.killTweensOf(this._notes)
    for (const p of this._noteParallax) {
      p.el.style.transform = ""
    }
    this._notes = []
    this._noteParallax = []
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
class Footer {
  private _headingSplit: SplitText | null = null
  private _descSplit: SplitText | null = null
  private _sendSplit: SplitText | null = null
  private _sendHoverTw: gsap.core.Tween | null = null
  private _sendEnter: (() => void) | null = null
  private _sendLeave: (() => void) | null = null
  private _sendEl: HTMLElement | null = null
  private _trigger: ScrollTrigger | null = null
  private _tl: gsap.core.Timeline | null = null

  /* ---------------------------------- main ---------------------------------- */
  buildHtml(section: HTMLElement) {
    this.destroy()

    const headingEl = section.querySelector<HTMLElement>("[data-footer-heading]")
    const descEl = section.querySelector<HTMLElement>("[data-footer-desc]")
    const topEls = section.querySelectorAll<HTMLElement>("[data-footer-top]")
    const formItems = section.querySelectorAll<HTMLElement>("[data-footer-form-item]")
    const sendEl = section.querySelector<HTMLElement>("[data-footer-send]")
    const linkEls = section.querySelectorAll<HTMLElement>("[data-footer-link]")
    const bottomEls = section.querySelectorAll<HTMLElement>("[data-footer-bottom]")

    // split heading + desc by lines
    if (headingEl) {
      this._headingSplit?.revert()
      this._headingSplit = new SplitText(headingEl, { type: "lines" })
    }
    if (descEl) {
      this._descSplit?.revert()
      this._descSplit = new SplitText(descEl, { type: "lines" })
    }

    // set initial states — smaller offsets for subtlety
    if (this._headingSplit) gsap.set(this._headingSplit.lines, { yPercent: 40, opacity: 0 })
    if (this._descSplit) gsap.set(this._descSplit.lines, { yPercent: 30, opacity: 0 })
    topEls.forEach((el) => gsap.set(el, { opacity: 0 }))
    formItems.forEach((el) => gsap.set(el, { opacity: 0 }))
    if (sendEl) gsap.set(sendEl, { opacity: 0 })
    linkEls.forEach((el) => gsap.set(el, { opacity: 0 }))
    bottomEls.forEach((el) => gsap.set(el, { opacity: 0 }))

    // animate on scroll
    this._tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: "top 60%",
        scroller: Properties.lenis?.options?.wrapper || undefined,
      },
    })

    const t = 0

    // top bar
    if (topEls.length) {
      this._tl.to(Array.from(topEls), { opacity: 1, duration: 1.2, ease: "power1.out" }, t)
    }

    // heading lines
    if (this._headingSplit) {
      this._tl.to(
        this._headingSplit.lines,
        { yPercent: 0, opacity: 1, duration: 1.4, ease: "power1.out", stagger: 0.08 },
        t + 0.3
      )
    }

    // description lines
    if (this._descSplit) {
      this._tl.to(
        this._descSplit.lines,
        { yPercent: 0, opacity: 1, duration: 1.2, ease: "power1.out", stagger: 0.06 },
        t + 0.6
      )
    }

    // form items
    if (formItems.length) {
      this._tl.to(Array.from(formItems), { opacity: 1, duration: 1, ease: "power1.out", stagger: 0.08 }, t + 0.8)
    }

    // send button
    if (sendEl) {
      this._tl.to(sendEl, { opacity: 1, duration: 0.8, ease: "power1.out" }, t + 1.4)

      // hover animation
      this._sendEl = sendEl
      const sendLabel = sendEl.querySelector<HTMLElement>("[data-footer-send-label]")
      if (sendLabel) {
        this._sendSplit = new SplitText(sendLabel, { type: "chars" })
        gsap.set(this._sendSplit.chars, { display: "inline-block" })

        const chars = this._sendSplit.chars
        this._sendEnter = () => {
          this._sendHoverTw?.kill()
          this._sendHoverTw = gsap.to(chars, {
            y: -3,
            color: "#D6453D",
            duration: 0.35,
            ease: "power2.out",
            stagger: 0.015,
            overwrite: true,
          })
        }
        this._sendLeave = () => {
          this._sendHoverTw?.kill()
          this._sendHoverTw = gsap.to(chars, {
            y: 0,
            color: "#2e2a27",
            duration: 0.35,
            ease: "power2.out",
            stagger: 0.015,
            overwrite: true,
          })
        }
        sendEl.addEventListener("mouseenter", this._sendEnter)
        sendEl.addEventListener("mouseleave", this._sendLeave)
      }
    }

    // social links
    if (linkEls.length) {
      this._tl.to(Array.from(linkEls), { opacity: 1, duration: 0.8, ease: "power1.out", stagger: 0.06 }, t + 1.0)
    }

    // bottom bars (mobile)
    if (bottomEls.length) {
      this._tl.to(Array.from(bottomEls), { opacity: 1, duration: 1, ease: "power1.out", stagger: 0.08 }, t + 1.0)
    }

    this._tl.eventCallback("onComplete", () => {
      // clear inline opacity so CSS defaults take over on resize
      const els = [...Array.from(topEls), ...Array.from(formItems), ...Array.from(linkEls), ...Array.from(bottomEls)]
      if (sendEl) els.push(sendEl)
      els.forEach((el) => gsap.set(el, { clearProps: "opacity" }))

      // revert splits to restore original DOM (no stale line wrappers on resize)
      this._headingSplit?.revert()
      this._headingSplit = null
      this._descSplit?.revert()
      this._descSplit = null
    })

    this._trigger = this._tl.scrollTrigger as ScrollTrigger
  }

  destroy() {
    this._tl?.kill()
    this._trigger?.kill()
    this._headingSplit?.revert()
    this._descSplit?.revert()
    if (this._sendEl && this._sendEnter) this._sendEl.removeEventListener("mouseenter", this._sendEnter)
    if (this._sendEl && this._sendLeave) this._sendEl.removeEventListener("mouseleave", this._sendLeave)
    this._sendHoverTw?.kill()
    this._sendSplit?.revert()
    this._sendEl = null
  }
}

/* -------------------------------------------------------------------------- */
/*                                    main                                    */
/* -------------------------------------------------------------------------- */
export class HomeRenderer extends DefaultRenderer {
  // loads

  // components
  // backgroundShader: BackgroundShader
  // heroShader: HeroShader
  work: Work
  // archives: Archives
  craft: CraftSection | null = null
  pricing: PricingSection | null = null
  // techStack: TechStack
  services: Services
  // about: About
  blog: Blog
  // footer: Footer
  // private _sceneBuilt = false

  // dom
  private _heroIntroTl: gsap.core.Timeline | null = null
  private _heroBodySplit: SplitText | null = null
  private _heroStack: HeroImageStack | null = null
  private _heroTitleCubes: HeroTitleCubes | null = null
  private _heroDepartureMm: gsap.MatchMedia | null = null

  // scene
  sceneDisposer = new SceneDisposer()

  /* ---------------------------------- scene --------------------------------- */
  setup(): void {
    super.setup()
  }

  load(): void {
    // this.heroShader.load()
    this.work.load()
  }

  buildScene() {
    // this.scene.add(this.backgroundShader.buildScene())
    // this.scene.add(this.heroShader.buildScene())
    // this.scene.add(this.work.buildScene())

    // post update
    this.resize(Properties.viewportWidth, Properties.viewportHeight)
  }

  buildHtml(): void {
    super.buildHtml()

    // const heroEl = document.querySelector("[data-hero-target]") as HTMLElement
    // if (heroEl) this.heroShader.buildHtml(heroEl)

    const heroSection = document.querySelector<HTMLElement>("[data-hero-section]")
    if (heroSection) {
      this._heroStack?.destroy()
      this._heroStack = new HeroImageStack(heroSection)
      this._heroStack.init()

      this._heroTitleCubes?.destroy()
      this._heroTitleCubes = new HeroTitleCubes(heroSection)
      this._heroTitleCubes.init()
    }

    const workSection = document.getElementById("work")
    if (workSection) this.work.buildHtml(workSection)

    // const archivesSection = document.getElementById("archives")
    // if (archivesSection) this.archives.buildHtml(archivesSection)

    const craftSection = document.getElementById("craft")
    if (craftSection) {
      this.craft?.destroy()
      this.craft = new CraftSection(craftSection)
      this.craft.init()
    }

    // const techStackSection = document.getElementById("tech-stack")
    // if (techStackSection) this.techStack.buildHtml(techStackSection)

    const servicesSection = document.getElementById("services")
    if (servicesSection) this.services.buildHtml(servicesSection)

    const pricingSection = document.getElementById("pricing")
    if (pricingSection) {
      this.pricing?.destroy()
      this.pricing = new PricingSection(pricingSection)
      this.pricing.init()
    }

    // const aboutSection = document.getElementById("about")
    // if (aboutSection) this.about.buildHtml(aboutSection)

    const blogSection = document.getElementById("blog")
    if (blogSection) this.blog.buildHtml(blogSection)

    // const footerSection = document.getElementById("footer")
    // if (footerSection) this.footer.buildHtml(footerSection)
  }

  enable(): void {
    super.enable()

    this.buildHtml()
    this.resize(Properties.viewportWidth, Properties.viewportHeight)

    // reset shader opacities (may have been zeroed by transitionOut)
    // this.heroShader.uniforms.u_globalOpacity.value = 1.0
    // this.work.videoShader.uniforms.u_globalOpacity.value = 1.0

    Properties.composer.addPass(this.renderPass, 0)
    Properties.lenis.scrollTo(0, { immediate: true })
    Properties.lenis.stop()
  }

  destroy(): void {
    super.destroy()

    this._heroIntroTl?.kill()
    this._heroIntroTl = null
    this._heroBodySplit?.revert()
    this._heroBodySplit = null
    this._heroDepartureMm?.revert()
    this._heroDepartureMm = null
    this._heroStack?.destroy()
    this._heroStack = null
    this._heroTitleCubes?.destroy()
    this._heroTitleCubes = null
    // this.heroShader.destroy()
    this.sceneDisposer.destroy()
    // this.archives.destroy()
    this.craft?.destroy()
    this.craft = null
    this.pricing?.destroy()
    this.pricing = null
    // this.techStack.destroy()
    this.services.destroy()
    // this.about.destroy()
    this.blog.destroy()
    // this.footer.destroy()
    Properties.composer.removePass(this.renderPass)
  }

  resize(width: number, height: number): void {
    super.resize(width, height)

    // this.heroShader.resize(this.viewport)
    // this.work.resize(this.viewport)
    this.craft?.resize()

    // refresh Lenis + ScrollTrigger so scrub/trigger positions recalculate
    Properties.lenis?.resize()
    ScrollTrigger.refresh()
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  update(_delta: number): void {
    // this.heroShader.update(this.viewport)
    this.work.update(this.viewport)
  }

  /* ------------------------------- transition ------------------------------- */
  transitionIn(): Promise<void> {
    // reset elements hidden by a previous transitionOut
    gsap.killTweensOf(Properties.routeManager.domContainer)
    gsap.set(Properties.routeManager.domContainer, { autoAlpha: 1 })

    const root = this.element ?? document
    const pageEl = root.querySelector<HTMLElement>(".page") ?? (root as HTMLElement)
    gsap.set(pageEl, { autoAlpha: 1 })

    // hero elements
    const sectionEl = root.querySelector<HTMLElement>("[data-hero-section]")
    const titleEl = root.querySelector<HTMLElement>("[data-hero-title]")
    const cardEls = Array.from(root.querySelectorAll<HTMLElement>("[data-hero-card]"))
    const descEl = root.querySelector<HTMLElement>("[data-hero-desc]")
    const labelEls = [
      root.querySelector<HTMLElement>("[data-hero-left-text]"),
      root.querySelector<HTMLElement>("[data-hero-right-text]"),
    ].filter((el): el is HTMLElement => !!el)
    const locationEl = root.querySelector<HTMLElement>("[data-hero-location]")

    if (!sectionEl) return Promise.resolve()

    // the section/background stays visible; we reveal its children over it
    sectionEl.classList.remove("opacity-0")
    gsap.set(sectionEl, { autoAlpha: 1 })

    this._heroIntroTl?.kill()
    this._heroIntroTl = null

    // split description into lines
    this._heroBodySplit?.revert()
    this._heroBodySplit = null
    let descLines: Element[] = []
    if (descEl) {
      this._heroBodySplit = new SplitText(descEl, { type: "lines", autoSplit: true })
      descLines = this._heroBodySplit.lines
    }

    // title flip-in timeline (null on touch / reduced-motion -> caller falls back)
    const titleTl = this._heroTitleCubes?.animateIn() ?? null

    // stack "sentence reveal" timeline (desktop only; null -> caller falls back to
    // the simple card deal + label reveal). When present it owns the cards AND the
    // flanking labels, so those are dropped from beats 2/3 below to avoid two
    // tweens fighting on the same props.
    const stackTl = this._heroStack?.animateIn() ?? null

    // reduced motion: a designed experience, not a hard pop. No transforms, no
    // pin, no scrub - the composition sits in its final layout and fades up once
    // (opacity only, ~0.35s). We use the Web Animations API instead of GSAP here
    // because the global GSAP timeline runs at timeScale 0 under reduced motion,
    // which would freeze a tweened fade at opacity 0.
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reducedMotion) {
      titleTl?.progress(1).kill()
      // land everything at its final visible layout, then fade the whole hero up
      gsap.set([titleEl, ...cardEls, ...descLines, ...labelEls, locationEl].filter(Boolean), {
        clearProps: "transform",
        autoAlpha: 1,
      })
      const innerEl = root.querySelector<HTMLElement>("[data-hero-inner]") ?? sectionEl
      innerEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: "ease-out" })
      return Promise.resolve()
    }

    // initial hidden states (animate only props the hover logic never touches).
    // when the stack timeline owns the cards + labels it has already set their
    // initial states, so don't clobber them here.
    if (!titleTl && titleEl) gsap.set(titleEl, { y: 30, autoAlpha: 0 })
    if (!stackTl) {
      gsap.set(cardEls, { autoAlpha: 0, scale: 0.9 })
      gsap.set(labelEls, { y: 20, autoAlpha: 0 })
    }
    gsap.set(descLines, { yPercent: 40, autoAlpha: 0 })
    if (locationEl) gsap.set(locationEl, { x: -20, autoAlpha: 0 })

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onStart: () => {
          resolve()
        },
        onComplete: () => {
          this._heroIntroTl = null
        },
      })

      this._heroIntroTl = tl

      // Three-beat settle mapped to the copy "I build sites that move. And land.
      // And last." - each beat lands and then *holds* (real stillness) before the
      // next, so the intro breathes. Soft power3 eases, no springs.

      // beat 1 "move" - the name arrives (~0 -> ~1.1s)
      if (titleTl) tl.add(titleTl, 0)
      else if (titleEl) tl.to(titleEl, { y: 0, autoAlpha: 1, duration: 0.9 }, 0)

      // beat 2 "land" - it comes down and stops. The sentence reveal (desktop), or
      // a plain card deal as the fallback. Held back ~0.3s after the title lands.
      if (stackTl) tl.add(stackTl, 1.4)
      else if (cardEls.length) tl.to(cardEls, { autoAlpha: 1, scale: 1, duration: 0.9, stagger: 0.08 }, 1.4)

      // beat 3 "last" - the composition locks. Supporting copy settles in quietly
      // after the stack has come to rest plus a ~0.25s hold (description +
      // location; labels are owned by the stack reveal when it runs).
      if (descLines.length) tl.to(descLines, { yPercent: 0, autoAlpha: 1, duration: 0.7, stagger: 0.08 }, 2.55)
      if (!stackTl && labelEls.length) tl.to(labelEls, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.06 }, 2.55)
      if (locationEl) tl.to(locationEl, { x: 0, autoAlpha: 1, duration: 0.7 }, 2.6)
    })
  }

  // The "departure": once the entrance has settled and Lenis is running, the hero
  // holds pinned (sticky inner over a tall section) for ~0.8 screen of scroll while
  // the locked composition gently recedes, then releases into the section below.
  // gsap.matchMedia() gates this to lg+ AND no-reduced-motion, and auto-reverts the
  // scoped tween/trigger when the query stops matching (resize across the lg line,
  // or motion preference change) - so mobile/reduced-motion never get a pin.
  private _buildHeroDeparture(): void {
    this._heroDepartureMm?.revert()
    this._heroDepartureMm = null

    const root = this.element ?? document
    const sectionEl = root.querySelector<HTMLElement>("[data-hero-section]")
    const innerEl = root.querySelector<HTMLElement>("[data-hero-inner]")
    if (!sectionEl || !innerEl) return

    const mm = gsap.matchMedia()
    this._heroDepartureMm = mm

    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      const tween = gsap.to(innerEl, {
        scale: 0.92,
        autoAlpha: 0.6,
        y: -40,
        ease: "power1.out",
        scrollTrigger: {
          trigger: sectionEl,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
        },
      })

      // scoped cleanup: matchMedia reverts this (and kills the ScrollTrigger) when
      // the query no longer matches or the whole mm is reverted on teardown.
      return () => {
        tween.scrollTrigger?.kill()
        tween.kill()
        gsap.set(innerEl, { clearProps: "transform,opacity,visibility" })
      }
    })
  }

  onEnterCompleted(): void {
    super.onEnterCompleted()
    this._buildHeroDeparture()
  }

  transitionOut(): Promise<void> {
    const root = this.element ?? document
    const sectionEl = root.querySelector<HTMLElement>("[data-hero-section]")
    const pageEl = root.querySelector<HTMLElement>(".page") ?? (root as HTMLElement)

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        defaults: { ease: "power2.in" },
        onComplete: resolve,
      })

      // DOM fade out
      tl.to(pageEl, { autoAlpha: 0, duration: 0.4 }, 0)
      if (sectionEl) tl.to(sectionEl, { autoAlpha: 0, duration: 0.3 }, 0)

      // WebGL shader fade out via uniform
      // tl.to(this.heroShader.uniforms.u_globalOpacity, { value: 0, duration: 0.4, ease: "power1.out" }, 0)
      // tl.to(this.work.videoShader.uniforms.u_globalOpacity, { value: 0, duration: 0.4, ease: "power1.out" }, 0)
    })
  }

  /* --------------------------------- public --------------------------------- */
  constructor(containerId?: string) {
    super(containerId)

    // this.backgroundShader = new BackgroundShader()
    // this.heroShader = new HeroShader()
    this.work = new Work()
    // this.archives = new Archives()
    // this.techStack = new TechStack()
    this.services = new Services()
    // this.about = new About()
    this.blog = new Blog()
    // this.footer = new Footer()

    this.setup()
    this.load()

    this.update = this.update.bind(this)
  }
}
