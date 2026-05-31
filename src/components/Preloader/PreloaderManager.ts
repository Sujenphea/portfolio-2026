import gsap from "gsap"
import { Properties } from "../../utils/properties"
import { RAFCollection } from "../../utils/RAFCollection"
import { formatProgress } from "./preloaderUtils"

export const preloaderContainerId = "loader-container"
export const preloaderLoaderProgressId = "loader-progress"

export class PreloaderManager {
  // html
  preloaderContainerEl: HTMLElement
  preloaderMessageEl: HTMLElement | null
  preloaderMessageTextEl: HTMLElement | null
  preloaderRetryButtonEl: HTMLButtonElement | null

  // counter
  private _percentEl: HTMLElement | null

  // curtain
  private _strips: HTMLElement[]

  // variables
  preloaderHidden = false
  percent = { value: 0, smoothValue: 0 }
  private timeoutActive = false

  /* --------------------------------- animate -------------------------------- */
  animatePreloader(percent: number) {
    this.percent.value = percent
  }

  // Take the full-screen container out of the page: once the curtain has lifted, the strips
  // are offscreen but the container still covers the viewport at z-20 and would swallow every
  // pointer event over the site. Neutralise it before handing control back.
  private hideContainer() {
    this.preloaderContainerEl.style.opacity = "0"
    this.preloaderContainerEl.style.visibility = "hidden"
    this.preloaderContainerEl.style.pointerEvents = "none"
  }

  hidePreloader() {
    RAFCollection.remove(this.update)
    this.hideTimeoutMessage()

    // ensure the final read is a clean "100"
    if (this._percentEl) this._percentEl.textContent = formatProgress(100)

    // Reduced motion: the global GSAP timeline is frozen (timeScale 0, see webgl.ts), which
    // stalls any tween with an explicit duration — so an animated exit would never reach its
    // onComplete and the loader would hang. Hide instantly and dispatch the reveal directly.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.hideContainer()
      Properties.loader.onLoadAnimationComplete.dispatch()
      return
    }

    const tl = gsap.timeline({
      onComplete: () => {
        this.hideContainer()
        Properties.loader.onLoadAnimationComplete.dispatch()
      },
    })

    // counter fades out first
    if (this._percentEl) {
      tl.to(this._percentEl, { autoAlpha: 0, duration: 0.4, ease: "power2.out" })
    }

    // strips lift up and off, staggered from centre, rounded leading edge
    if (this._strips.length) {
      tl.to(
        this._strips,
        {
          yPercent: -100,
          borderTopLeftRadius: "50%",
          borderTopRightRadius: "50%",
          duration: 0.9,
          ease: "power3.inOut",
          stagger: { each: 0.08, from: "center" },
        },
        "-=0.15"
      )
    } else {
      // no strips found — fall back to a clean container fade
      tl.to(this.preloaderContainerEl, { autoAlpha: 0, duration: 0.5 }, "-=0.2")
    }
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
    this.preloaderContainerEl.style.pointerEvents = ""

    // undo any exit-timeline transforms so a retry starts from a clean curtain
    if (this._percentEl) {
      this._percentEl.textContent = formatProgress(0)
      gsap.set(this._percentEl, { autoAlpha: 1 })
    }
    if (this._strips.length) {
      gsap.set(this._strips, { yPercent: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 })
    }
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

  update() {
    this.percent.smoothValue += (this.percent.value - this.percent.smoothValue) * 0.1

    // update counter text
    if (this._percentEl) {
      this._percentEl.textContent = formatProgress(this.percent.smoothValue)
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

    this._percentEl = document.getElementById("loader-percent")
    this._strips = Array.from(document.querySelectorAll<HTMLElement>("[data-loader-strip]"))

    if (this._percentEl) this._percentEl.textContent = formatProgress(0)

    this.update = this.update.bind(this)
    RAFCollection.add(this.update)

    Properties.loader.onTimeout.add(this.handleTimeout)
    this.preloaderRetryButtonEl?.addEventListener("click", this.handleRetry)
  }
}
