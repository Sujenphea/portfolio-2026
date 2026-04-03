import gsap from "gsap"
import { Properties } from "../../utils/properties"
import { RAFCollection } from "../../utils/RAFCollection"

export const preloaderContainerId = "loader-container"
export const preloaderLoaderProgressId = "loader-progress"

export class PreloaderManager {
  // html
  preloaderContainerEl: HTMLElement
  preloaderLoaderProgressEl: HTMLElement
  preloaderMessageEl: HTMLElement | null
  preloaderMessageTextEl: HTMLElement | null
  preloaderRetryButtonEl: HTMLButtonElement | null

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
    this.preloaderLoaderProgressEl.style.transform = "scaleX(0)"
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
    this.preloaderLoaderProgressEl.style.transform = `scaleX(${this.percent.smoothValue / 100})`

    // exit
    if (!this.preloaderHidden && this.percent.smoothValue >= 99) {
      this.preloaderHidden = true

      this.hidePreloader()
    }
  }

  /* --------------------------------- public --------------------------------- */
  constructor() {
    this.preloaderContainerEl = document.getElementById(preloaderContainerId) as HTMLElement
    this.preloaderLoaderProgressEl = document.getElementById(preloaderLoaderProgressId) as HTMLElement
    this.preloaderMessageEl = document.getElementById("loader-message")
    this.preloaderMessageTextEl = document.getElementById("loader-message-text")
    this.preloaderRetryButtonEl = document.getElementById("loader-retry") as HTMLButtonElement | null

    this.update = this.update.bind(this)
    RAFCollection.add(this.update)

    Properties.loader.onTimeout.add(this.handleTimeout)
    this.preloaderRetryButtonEl?.addEventListener("click", this.handleRetry)
  }
}
