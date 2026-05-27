import gsap from "gsap"
import { Properties } from "../../utils/properties"
import { RAFCollection } from "../../utils/RAFCollection"

export const preloaderContainerId = "loader-container"
export const preloaderLoaderProgressId = "loader-progress"

export class PreloaderManager {
  // html
  preloaderContainerEl: HTMLElement
  preloaderMessageEl: HTMLElement | null
  preloaderMessageTextEl: HTMLElement | null
  preloaderRetryButtonEl: HTMLButtonElement | null

  // image carousel
  private _imageWrapper: HTMLElement | null
  private _images: HTMLElement[]
  private _currentIndex = 0
  private _animating = false
  private _autoTimer: number | null = null

  // percentage
  private _percentEl: HTMLElement | null

  // variables
  preloaderHidden = false
  percent = { value: 0, smoothValue: 0 }
  private timeoutActive = false

  /* --------------------------------- animate -------------------------------- */
  animatePreloader(percent: number) {
    this.percent.value = percent
  }

  hidePreloader() {
    RAFCollection.remove(this.update)
    this.hideTimeoutMessage()
    this.stopAutoTimer()

    gsap
      .timeline({
        onComplete: () => {
          Properties.loader.onLoadAnimationComplete.dispatch()
        },
      })
      .to(this.preloaderContainerEl, {
        autoAlpha: 0,
        duration: 0.5,
        delay: 0.2,
      })
  }

  private showTimeoutMessage(context?: string) {
    this.timeoutActive = true

    if (this.preloaderMessageEl) {
      this.preloaderMessageEl.classList.remove("opacity-0", "pointer-events-none")
      this.preloaderMessageEl.classList.add("opacity-100")
    }

    if (this.preloaderMessageTextEl) {
      const baseText = "Taking longer than expected."
      this.preloaderMessageTextEl.textContent = context ? `${baseText} (${context})` : baseText
    }
  }

  private hideTimeoutMessage() {
    this.timeoutActive = false
    if (this.preloaderMessageEl) {
      this.preloaderMessageEl.classList.add("opacity-0", "pointer-events-none")
      this.preloaderMessageEl.classList.remove("opacity-100")
    }
  }

  private resetProgress() {
    this.preloaderHidden = false
    this.percent = { value: 0, smoothValue: 0 }
    this.preloaderContainerEl.style.opacity = "1"
    this.preloaderContainerEl.style.visibility = "visible"
    if (this._percentEl) this._percentEl.textContent = "0%"
  }

  private handleTimeout = (payload: { context?: string } = {}) => {
    this.showTimeoutMessage(payload.context)
  }

  private handleRetry = () => {
    if (this.timeoutActive) {
      this.hideTimeoutMessage()
      this.resetProgress()
      Properties.loader.reset()
      Properties.loader.load()
    }
  }

  /* ----------------------------- image carousel ----------------------------- */
  private startAutoTimer() {
    this.stopAutoTimer()
    // first cycle fires quickly, then regular interval
    const firstTimer = window.setTimeout(() => {
      this.cycleImage()
      this._autoTimer = window.setInterval(this.cycleImage, 1500)
    }, 800)
    this._autoTimer = firstTimer
  }

  private stopAutoTimer() {
    if (this._autoTimer !== null) {
      window.clearTimeout(this._autoTimer)
      window.clearInterval(this._autoTimer)
      this._autoTimer = null
    }
  }

  private cycleImage = () => {
    if (this._animating || this._images.length < 2) return
    this._animating = true

    const current = this._images[this._currentIndex]
    const nextIndex = (this._currentIndex + 1) % this._images.length
    const next = this._images[nextIndex]

    const tl = gsap.timeline({
      onComplete: () => {
        this._currentIndex = nextIndex
        this._animating = false
      },
    })

    // current out (3D flip)
    tl.to(current, {
      scale: 0,
      opacity: 0,
      rotateY: 90,
      duration: 0.3,
      ease: "power2.in",
    })

    // next in (3D pop)
    tl.fromTo(
      next,
      { scale: 0, opacity: 0, rotateY: -90 },
      {
        scale: 1,
        opacity: 1,
        rotateY: 0,
        duration: 0.5,
        ease: "back.out(2)",
      }
    )
  }

  private handleImageEnter = () => {
    const img = this._images[this._currentIndex]
    if (img) gsap.to(img, { scale: 1.1, duration: 0.3, ease: "power2.out", overwrite: true })
  }

  private handleImageLeave = () => {
    const img = this._images[this._currentIndex]
    if (img) gsap.to(img, { scale: 1, duration: 0.3, ease: "power2.out", overwrite: true })
  }

  update() {
    this.percent.smoothValue += (this.percent.value - this.percent.smoothValue) * 0.1

    // update percentage text
    if (this._percentEl) {
      this._percentEl.textContent = `${Math.round(this.percent.smoothValue)}%`
    }

    // exit
    if (!this.preloaderHidden && this.percent.smoothValue >= 99) {
      this.preloaderHidden = true

      this.hidePreloader()
    }
  }

  /* --------------------------------- public --------------------------------- */
  constructor() {
    this.preloaderContainerEl = document.getElementById(preloaderContainerId) as HTMLElement
    this.preloaderMessageEl = document.getElementById("loader-message")
    this.preloaderMessageTextEl = document.getElementById("loader-message-text")
    this.preloaderRetryButtonEl = document.getElementById("loader-retry") as HTMLButtonElement | null

    // image carousel
    this._imageWrapper = document.getElementById("loader-image-wrapper")
    this._images = Array.from(document.querySelectorAll<HTMLElement>("[data-loader-image]"))
    // shuffle
    for (let i = this._images.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[this._images[i], this._images[j]] = [this._images[j], this._images[i]]
    }
    this._percentEl = document.getElementById("loader-percent")

    if (this._imageWrapper) {
      this._imageWrapper.addEventListener("click", () => {
        this.cycleImage()
        this.startAutoTimer() // reset timer on manual click
      })
      this._imageWrapper.addEventListener("mouseenter", this.handleImageEnter)
      this._imageWrapper.addEventListener("mouseleave", this.handleImageLeave)

      // animate first image in
      const first = this._images[0]
      if (first) {
        gsap.fromTo(
          first,
          { scale: 0, opacity: 0, rotateY: -90 },
          { scale: 1, opacity: 1, rotateY: 0, duration: 0.5, ease: "back.out(2)", delay: 0.2 }
        )
      }

      this.startAutoTimer()
    }

    this.update = this.update.bind(this)
    RAFCollection.add(this.update)

    Properties.loader.onTimeout.add(this.handleTimeout)
    this.preloaderRetryButtonEl?.addEventListener("click", this.handleRetry)
  }
}
