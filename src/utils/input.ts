import MinSignal from "min-signal"
import { MathUtils, Vector2 } from "three"
import { Browser } from "./browser"
import { normalizeWheel } from "./normaliseWheel"
import { Properties } from "./properties"

export class Input {
  // hover
  static mouseXY = new Vector2()
  static mousePixelXY = new Vector2()
  static mouseScreenXY = new Vector2()

  static deltaXY = new Vector2()
  static deltaScreenXY = new Vector2()
  static deltaPixelXY = new Vector2()

  static _prevMouseXY = new Vector2()
  static prevMouseXY = new Vector2()
  static _prevMouseScreenXY = new Vector2()
  static prevMouseScreenXY = new Vector2()
  static _prevMousePixelXY = new Vector2()
  static prevMousePixelXY = new Vector2()

  // mouse down
  static downXY = new Vector2()
  static downPixelXY = new Vector2()

  static deltaDownXY = new Vector2()
  static deltaDownPixelXY = new Vector2()
  static deltaDownPixelDistance = 0

  // scroll
  static deltaWheel = 0
  static isWheelScrolling = false

  // - scroll x
  static deltaScrollX = 0
  static lastScrollXDirection = 0

  // - scroll y
  static deltaScrollY = 0
  static lastScrollYDirection = 0

  // drag
  static isDown = false
  static downTime = 0

  static isDragScrollingX = false
  static isDragScrollingY = false
  static needsCheckDragScrollDirection = false
  static canDesktopDragScroll = false

  static deltaDragScrollX = 0
  static deltaDragScrollY = 0

  // touch
  static isTouch = false

  // emitters
  static onDownEmitter = new MinSignal()
  static onDragEmitter = new MinSignal()
  static onUpEmitter = new MinSignal()
  static onScrollEmitter = new MinSignal()

  /* --------------------------------- public --------------------------------- */
  static preInit() {
    document.addEventListener("mousedown", this._onDown.bind(this), { passive: false })
    document.addEventListener("touchstart", this._getTouchBound(this, this._onDown), { passive: false })
    document.addEventListener("mousemove", this._onMove.bind(this), { passive: false })
    document.addEventListener("touchmove", this._getTouchBound(this, this._onMove), { passive: false })
    document.addEventListener("mouseup", this._onUp.bind(this), { passive: false })
    document.addEventListener("touchend", this._getTouchBound(this, this._onUp), { passive: false })

    // wheel
    document.addEventListener("wheel", this._onWheel.bind(this), { passive: false })
    // document.addEventListener("mousewheel", this._onWheel.bind(this)) // wheel event supersedes support
  }

  static update() {}

  static postUpdate() {
    this.deltaWheel = 0

    this.deltaScrollX = 0
    this.deltaScrollY = 0

    this.deltaDragScrollX = 0
    this.deltaDragScrollY = 0

    this.deltaXY.set(0, 0)
    this.deltaScreenXY.set(0, 0)
    this.deltaPixelXY.set(0, 0)
    this.prevMouseXY.copy(this.mouseXY)
    this.prevMouseScreenXY.copy(this.mouseScreenXY)
    this.prevMousePixelXY.copy(this.mousePixelXY)

    this.isWheelScrolling = false
  }

  static destroy() {
    document.removeEventListener("mousedown", this._onDown.bind(this))
    document.removeEventListener("touchstart", this._getTouchBound(this, this._onDown))
    document.removeEventListener("mousemove", this._onMove.bind(this))
    document.removeEventListener("touchmove", this._getTouchBound(this, this._onMove))
    document.removeEventListener("mouseup", this._onUp.bind(this))
    document.removeEventListener("touchend", this._getTouchBound(this, this._onUp))

    // wheel
    document.removeEventListener("wheel", this._onWheel.bind(this))
  }

  /* ---------------------------------- utils --------------------------------- */
  static _getInputXY(ev: MouseEvent | Touch, outputVector: Vector2) {
    outputVector.set((ev.clientX / Properties.viewportWidth) * 2 - 1, 1 - (ev.clientY / Properties.viewportHeight) * 2)

    return outputVector
  }

  static _getInputPixelXY(ev: MouseEvent | Touch, outputVector: Vector2) {
    outputVector.set(ev.clientX, ev.clientY)
  }

  static _getInputScreenXY(ev: MouseEvent | Touch, outputVector: Vector2) {
    outputVector.set(ev.clientX / Properties.viewportWidth, 1 - ev.clientY / Properties.viewportHeight)
  }

  /* -------------------------------- listeners ------------------------------- */
  static _onDown(e: MouseEvent | Touch) {
    if (typeof TouchEvent !== "undefined" && e instanceof TouchEvent) {
      this.isTouch = true
    } else {
      this.isTouch = false
    }

    this.isDown = true
    this.downTime = +new Date()

    // reset hover
    this.deltaXY.set(0, 0)
    this.deltaScreenXY.set(0, 0)
    this.deltaPixelXY.set(0, 0)

    this._getInputXY(e, this.downXY)
    this._getInputXY(e, this._prevMouseScreenXY)
    this._getInputPixelXY(e, this.downPixelXY)
    this._prevMouseXY.copy(this.downXY)
    this._prevMousePixelXY.copy(this.downPixelXY)

    this.deltaXY.set(0, 0)
    this.deltaScreenXY.set(0, 0)
    this.deltaPixelXY.set(0, 0)
    this._getInputXY(e, this.mouseXY)

    this.isDragScrollingX = false
    this.isDragScrollingY = false

    this.needsCheckDragScrollDirection = false
    this._onMove(e)
    this.needsCheckDragScrollDirection = true

    // emitter
    this.onDownEmitter.dispatch()
  }

  static _onMove(e: MouseEvent | Touch) {
    // Update input coordinates
    this._getInputXY(e, this.mouseXY)
    this._getInputScreenXY(e, this.mouseScreenXY)
    this._getInputPixelXY(e, this.mousePixelXY)

    // Calculate deltas
    this.deltaXY.copy(this.mouseXY).sub(this._prevMouseXY)
    this.deltaScreenXY.copy(this.mouseScreenXY).sub(this._prevMouseScreenXY)
    this.deltaPixelXY.copy(this.mousePixelXY).sub(this._prevMousePixelXY)

    // Store previous positions
    this._prevMouseXY.copy(this.mouseXY)
    this._prevMouseScreenXY.copy(this.mouseScreenXY)
    this._prevMousePixelXY.copy(this.mousePixelXY)

    // emitter
    if (this.isDown) {
      // Compute drag distances
      this.deltaDownXY.copy(this.mouseXY).sub(this.downXY)
      this.deltaDownPixelXY.copy(this.mousePixelXY).sub(this.downPixelXY)
      this.deltaDownPixelDistance = this.deltaDownPixelXY.length()

      // Check drag scroll direction (only once per drag start)
      if (this.needsCheckDragScrollDirection && (Browser.isMobile || this.canDesktopDragScroll)) {
        this.isDragScrollingX = Math.abs(this.deltaPixelXY.x) > Math.abs(this.deltaPixelXY.y)
        this.isDragScrollingY = !this.isDragScrollingX
        this.needsCheckDragScrollDirection = false
      }

      // Handle horizontal drag scrolling
      if (this.isDragScrollingX) {
        this.deltaDragScrollX += -this.deltaPixelXY.x
        this.deltaScrollX += -this.deltaPixelXY.x + this.deltaWheel
        this.lastScrollXDirection = this.deltaDragScrollX > 0 ? 1 : -1
        // this.onXScrolled.dispatch(e.target)
      }

      // Handle vertical drag scrolling
      if (this.isDragScrollingY) {
        this.deltaDragScrollY += -this.deltaPixelXY.y
        this.deltaScrollY += -this.deltaPixelXY.y + this.deltaWheel
        this.lastScrollYDirection = this.deltaDragScrollY > 0 ? 1 : -1
        // this.onYScrolled.dispatch(e.target)
      }

      this.onDragEmitter.dispatch()
    }
  }

  static _onUp(e: MouseEvent | Touch) {
    const offsetX = e.clientX - this.downPixelXY.x
    const offsetY = e.clientY - this.downPixelXY.y

    if (Math.sqrt(offsetX * offsetX + offsetY * offsetY) < 40 && +new Date() - this.downTime < 300) {
      this._getInputXY(e, this.mouseXY)
    }

    this.isDown = false

    // emitter
    this.onUpEmitter.dispatch()
  }

  static _getTouchBound(e: Input, t: (e: MouseEvent | Touch) => void, r?: boolean) {
    return (n: TouchEvent) => {
      if (r && n.preventDefault) {
        n.preventDefault()
      }

      t.call(e, n.changedTouches[0] || n.touches[0])
    }
  }

  static _onWheel(e: WheelEvent) {
    let scroll = normalizeWheel(e).pixelY
    scroll = MathUtils.clamp(scroll, -200, 200)

    this.onScrollEmitter.dispatch(scroll)

    this.deltaWheel += scroll
    this.isWheelScrolling = true

    this.deltaScrollX = this.deltaWheel
    this.deltaScrollY = this.deltaWheel

    this.lastScrollXDirection = this.deltaWheel > 0 ? 1 : -1
    this.lastScrollYDirection = this.deltaWheel > 0 ? 1 : -1
  }
}
