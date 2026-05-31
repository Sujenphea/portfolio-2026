import gsap from "gsap"
import { RAFCollection } from "../utils/RAFCollection"
import { queryOrNull } from "../utils/utils"

type CardState = { x: number; y: number; rotate: number }

const RESTING: CardState[] = [
  { x: 0, y: 8, rotate: -6 },
  { x: 0, y: 2, rotate: -4 },
  { x: 0, y: 0, rotate: 3 },
  { x: 0, y: 2, rotate: -2 },
  { x: 0, y: 8, rotate: -3 },
]

const EXPANDED: CardState[] = [
  { x: -180, y: -8, rotate: -10 },
  { x: -90, y: -4, rotate: -5 },
  { x: 0, y: -10, rotate: 0 },
  { x: 90, y: -4, rotate: 5 },
  { x: 180, y: -8, rotate: 10 },
]

export class HeroImageStack {
  private _section: HTMLElement
  private _stackEl: HTMLElement | null = null
  private _cards: HTMLElement[] = []
  private _leftText: HTMLElement | null = null
  private _rightText: HTMLElement | null = null
  private _listenersAttached = false
  // hover handoff gate: the entrance animates the same props the hover uses
  // (word x/y, card x/y/rotate), so listeners must not attach until the entrance
  // timeline has finished and left everything at the state hover expects. Defaults
  // true so hover still works if no entrance runs; animateIn() flips it for the
  // duration of the desktop entrance.
  private _entranceDone = true
  private _hoverMql: MediaQueryList | null = null
  private _desktopMql: MediaQueryList | null = null
  private _reducedMotionMql: MediaQueryList | null = null

  /* -------------------------------- functions ------------------------------- */
  private _applyResting = () => {
    this._cards.forEach((card, i) => {
      const s = RESTING[i] ?? RESTING[RESTING.length - 1]
      gsap.set(card, {
        xPercent: -50,
        yPercent: -50,
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        transformOrigin: "50% 100%",
      })
    })
  }

  private _setWillChange = (on: boolean) => {
    const value = on ? "transform" : ""
    this._cards.forEach((card) => {
      card.style.willChange = value
    })
    if (this._leftText) this._leftText.style.willChange = value
    if (this._rightText) this._rightText.style.willChange = value
  }

  private _onEnter = () => {
    this._setWillChange(true)

    this._cards.forEach((card, i) => {
      const s = EXPANDED[i] ?? EXPANDED[EXPANDED.length - 1]
      gsap.to(card, {
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        duration: 0.55,
        ease: "power3.out",
        overwrite: true,
        delay: i * 0.025,
      })
    })

    const { leftPush, rightPush } = this._computeTextPush()
    if (this._leftText) {
      gsap.to(this._leftText, { x: leftPush, duration: 0.55, ease: "power3.out", overwrite: true })
    }
    if (this._rightText) {
      gsap.to(this._rightText, { x: rightPush, duration: 0.55, ease: "power3.out", overwrite: true })
    }
  }

  private _computeTextPush() {
    if (!this._stackEl || this._cards.length === 0) return { leftPush: 0, rightPush: 0 }

    const stackRect = this._stackEl.getBoundingClientRect()
    const stackCenterX = stackRect.left + stackRect.width / 2
    const cardWidth = this._cards[0]?.offsetWidth ?? 0
    const halfCard = cardWidth / 2

    // leftmost expanded card edge in viewport coords
    const minCenter = EXPANDED.reduce((m, s) => Math.min(m, s.x), 0)
    const maxCenter = EXPANDED.reduce((m, s) => Math.max(m, s.x), 0)
    const leftmostEdge = stackCenterX + minCenter - halfCard
    const rightmostEdge = stackCenterX + maxCenter + halfCard

    const gap = 24

    let leftPush = 0
    if (this._leftText) {
      const leftRect = this._leftText.getBoundingClientRect()
      const currentX = (gsap.getProperty(this._leftText, "x") as number) || 0
      const restRight = leftRect.right - currentX
      const overlap = restRight + gap - leftmostEdge
      if (overlap > 0) leftPush = -overlap
    }

    let rightPush = 0
    if (this._rightText) {
      const rightRect = this._rightText.getBoundingClientRect()
      const currentX = (gsap.getProperty(this._rightText, "x") as number) || 0
      const restLeft = rightRect.left - currentX
      const overlap = rightmostEdge + gap - restLeft
      if (overlap > 0) rightPush = overlap
    }

    return { leftPush, rightPush }
  }

  private _onLeave = () => {
    let remaining = this._cards.length + (this._leftText ? 1 : 0) + (this._rightText ? 1 : 0)
    const clearOnDone = () => {
      remaining -= 1
      if (remaining <= 0) this._setWillChange(false)
    }

    this._cards.forEach((card, i) => {
      const s = RESTING[i] ?? RESTING[RESTING.length - 1]
      gsap.to(card, {
        x: s.x,
        y: s.y,
        rotate: s.rotate,
        duration: 0.5,
        ease: "power3.inOut",
        overwrite: true,
        onComplete: clearOnDone,
      })
    })

    if (this._leftText) {
      gsap.to(this._leftText, { x: 0, duration: 0.5, ease: "power3.inOut", overwrite: true, onComplete: clearOnDone })
    }
    if (this._rightText) {
      gsap.to(this._rightText, { x: 0, duration: 0.5, ease: "power3.inOut", overwrite: true, onComplete: clearOnDone })
    }
  }

  /* -------------------------------- entrance -------------------------------- */
  // Computes the translate each flanking word needs so the two render as a single
  // centered phrase ("Frontend Developer") on the stack's vertical midline. Read
  // at call time (layout settled, post-preloader) so it stays correct across the
  // lg/xl breakpoints. `gap` is the space between the two words in the joined
  // phrase. Returns nulls when refs/measurements aren't available.
  private _computeJoin(gap = 16) {
    if (!this._stackEl || !this._leftText || !this._rightText) return null

    const stackRect = this._stackEl.getBoundingClientRect()
    const leftRect = this._leftText.getBoundingClientRect()
    const rightRect = this._rightText.getBoundingClientRect()

    // strip any current transform so we measure each word's untranslated home box
    const leftX = (gsap.getProperty(this._leftText, "x") as number) || 0
    const leftY = (gsap.getProperty(this._leftText, "y") as number) || 0
    const rightX = (gsap.getProperty(this._rightText, "x") as number) || 0
    const rightY = (gsap.getProperty(this._rightText, "y") as number) || 0

    const leftHomeLeft = leftRect.left - leftX
    const leftHomeCenterY = leftRect.top - leftY + leftRect.height / 2
    const rightHomeLeft = rightRect.left - rightX
    const rightHomeCenterY = rightRect.top - rightY + rightRect.height / 2

    const stackCenterX = stackRect.left + stackRect.width / 2
    const stackCenterY = stackRect.top + stackRect.height / 2

    // place the joined phrase centered on the stack: [left][gap][right]
    const phraseWidth = leftRect.width + gap + rightRect.width
    const phraseLeft = stackCenterX - phraseWidth / 2

    return {
      leftX: phraseLeft - leftHomeLeft,
      leftY: stackCenterY - leftHomeCenterY,
      rightX: phraseLeft + leftRect.width + gap - rightHomeLeft,
      rightY: stackCenterY - rightHomeCenterY,
    }
  }

  // Page-load reveal (desktop only): the two words start joined as one centered
  // phrase over a clipped stack, then split outward to their home positions while
  // the stack's clip opens from a center seam and the cards deal out into the
  // resting fan. Returns a timeline for the caller to drop into the master
  // entrance timeline, or null when the desktop/hover/motion gate isn't met (the
  // caller then falls back to the simple reveal).
  animateIn(): gsap.core.Timeline | null {
    const gateOk = !!this._hoverMql?.matches && !!this._desktopMql?.matches && !this._reducedMotionMql?.matches
    if (!gateOk || !this._stackEl || !this._cards.length) return null

    const join = this._computeJoin()
    if (!join) return null

    // hold the hover gate shut and detach any listeners init() may have wired
    this._entranceDone = false
    if (this._listenersAttached) {
      this._stackEl.removeEventListener("pointerenter", this._onEnter)
      this._stackEl.removeEventListener("pointerleave", this._onLeave)
      this._listenersAttached = false
    }

    this._setWillChange(true)

    // initial state: words joined as one centered phrase (invisible until the
    // phrase fades in); stack clipped to a thin center seam with the cards
    // collapsed at center and invisible.
    gsap.set(this._leftText, { x: join.leftX, y: join.leftY, autoAlpha: 0 })
    gsap.set(this._rightText, { x: join.rightX, y: join.rightY, autoAlpha: 0 })
    gsap.set(this._cards, {
      xPercent: -50,
      yPercent: -50,
      x: 0,
      y: 0,
      rotate: 0,
      scale: 0.9,
      autoAlpha: 0,
      transformOrigin: "50% 100%",
    })
    gsap.set(this._stackEl, { clipPath: "inset(0% 50% 0% 50%)" })

    // deal order: center card first, fanning outward
    const mid = (this._cards.length - 1) / 2
    const byCenter = this._cards.map((card, i) => ({ card, i, d: Math.abs(i - mid) })).sort((a, b) => a.d - b.d)

    const tl = gsap.timeline({
      onComplete: () => {
        // land everything at the exact state hover expects, then open the gate
        this._applyResting()
        gsap.set([this._leftText, this._rightText].filter(Boolean), { x: 0, y: 0 })
        gsap.set(this._stackEl, { clipPath: "none" })
        this._setWillChange(false)
        this._entranceDone = true
        this._syncInteractivity()
      },
    })

    // fade the joined phrase in briefly so it reads as one phrase before it splits
    tl.to([this._leftText, this._rightText], { autoAlpha: 1, duration: 0.45, ease: "power2.out" }, 0)

    // open the clip seam
    tl.to(this._stackEl, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.7, ease: "power3.out" }, 0.8)

    // deal the cards out from the seam into their resting fan
    byCenter.forEach(({ card, i }, order) => {
      const s = RESTING[i] ?? RESTING[RESTING.length - 1]
      tl.to(
        card,
        {
          x: s.x,
          y: s.y,
          rotate: s.rotate,
          scale: 1,
          autoAlpha: 1,
          duration: 0.7,
          ease: "power3.out",
        },
        0.8 + order * 0.07
      )
    })

    // the words resolve in two distinct phases:
    // 1. snappy horizontal slide into their columns, aligned with the card deal
    const wordsHX = 0.45
    tl.to([this._leftText, this._rightText], { x: 0, duration: wordsHX, ease: "power3.out" }, 0.8)
    // 2. then the vertical offset settles into the final position
    tl.to([this._leftText, this._rightText], { y: 0, duration: 0.6, ease: "power3.inOut" }, 0.8 + wordsHX - 0.2)

    return tl
  }

  /* ---------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
  }

  init() {
    const stackEl = queryOrNull<HTMLElement>("[data-hero-stack]", this._section)
    if (!stackEl) return

    const cards = Array.from(stackEl.querySelectorAll<HTMLElement>("[data-hero-card]"))
    if (cards.length === 0) return

    this._stackEl = stackEl
    this._cards = cards
    this._leftText = queryOrNull<HTMLElement>("[data-hero-left-text]", this._section)
    this._rightText = queryOrNull<HTMLElement>("[data-hero-right-text]", this._section)

    this._applyResting()
    if (this._leftText) gsap.set(this._leftText, { x: 0 })
    if (this._rightText) gsap.set(this._rightText, { x: 0 })

    this._hoverMql = window.matchMedia("(hover: hover)")
    this._desktopMql = window.matchMedia("(min-width: 1024px)")
    this._reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)")
    this._hoverMql.addEventListener("change", this._syncInteractivity)
    this._desktopMql.addEventListener("change", this._syncInteractivity)
    this._reducedMotionMql.addEventListener("change", this._syncInteractivity)

    this._syncInteractivity()
  }

  private _syncInteractivity = () => {
    const shouldEnable =
      this._entranceDone && !!this._hoverMql?.matches && !!this._desktopMql?.matches && !this._reducedMotionMql?.matches

    if (shouldEnable && !this._listenersAttached && this._stackEl) {
      this._stackEl.addEventListener("pointerenter", this._onEnter)
      this._stackEl.addEventListener("pointerleave", this._onLeave)
      this._listenersAttached = true
    } else if (!shouldEnable && this._listenersAttached && this._stackEl) {
      this._stackEl.removeEventListener("pointerenter", this._onEnter)
      this._stackEl.removeEventListener("pointerleave", this._onLeave)
      this._listenersAttached = false

      // snap back to resting in case we were mid-hover
      const targets: HTMLElement[] = [...this._cards]
      if (this._leftText) targets.push(this._leftText)
      if (this._rightText) targets.push(this._rightText)
      if (targets.length) gsap.killTweensOf(targets)
      this._applyResting()
      if (this._leftText) gsap.set(this._leftText, { x: 0 })
      if (this._rightText) gsap.set(this._rightText, { x: 0 })
    }
  }

  destroy() {
    this._hoverMql?.removeEventListener("change", this._syncInteractivity)
    this._desktopMql?.removeEventListener("change", this._syncInteractivity)
    this._reducedMotionMql?.removeEventListener("change", this._syncInteractivity)
    this._hoverMql = null
    this._desktopMql = null
    this._reducedMotionMql = null

    if (this._listenersAttached && this._stackEl) {
      this._stackEl.removeEventListener("pointerenter", this._onEnter)
      this._stackEl.removeEventListener("pointerleave", this._onLeave)
    }

    const targets: HTMLElement[] = [...this._cards]
    if (this._leftText) targets.push(this._leftText)
    if (this._rightText) targets.push(this._rightText)
    if (targets.length) gsap.killTweensOf(targets)

    this._stackEl = null
    this._cards = []
    this._leftText = null
    this._rightText = null
    this._listenersAttached = false
  }
}

/* -------------------------------------------------------------------------- */
/*                              hero title cubes                              */
/* -------------------------------------------------------------------------- */

// Cube depth as a fraction of the glyph font-size. Deeper = the two faces sit
// further apart in Z, so the rotation reads as a solid cube rather than two
// overlapping cards. Kept in `em` so the effect scales with the responsive
// title (25vw / 16vw) without a JS resize handler.
const CUBE_DEPTH_EM = 0.8
const HALF_DEPTH = `${CUBE_DEPTH_EM / 2}em`

// Breathing room around each glyph (em). Vertical room is what the up/down
// tumble needs so it doesn't overlap the line above/below; horizontal is kept
// minimal to preserve the title's tight tracking.
const GLYPH_PAD_Y = "0.28em"
const GLYPH_PAD_X = "0em"

// Each tumble pairs a target rotation (applied to the rotating `.cube`) with the
// resting transform of the single accent face. The face sits at the inverse of
// the target rotation so that, once the cube settles, the face lands flush
// facing the viewer and shows the glyph again.
type Tumble = { rotationX: number; rotationY: number; face: string }
const TITLE_TUMBLES: Tumble[] = [
  { rotationX: -90, rotationY: 0, face: `rotateX(90deg) translateZ(${HALF_DEPTH})` }, // up
  { rotationX: 90, rotationY: 0, face: `rotateX(-90deg) translateZ(${HALF_DEPTH})` }, // down
  { rotationX: 0, rotationY: 90, face: `rotateY(-90deg) translateZ(${HALF_DEPTH})` }, // right
  { rotationX: 0, rotationY: -90, face: `rotateY(90deg) translateZ(${HALF_DEPTH})` }, // left
]

// Critically-damped spring (no overshoot) used instead of fixed-duration tweens:
// rotation eases toward a target every frame, so interruptions (rapid re-hover,
// reversing mid-flight) stay velocity-continuous and smooth instead of killing
// and restarting a tween from zero velocity. Higher omega = snappier settle
// (~4.6/omega seconds). Driven by the shared rAF (delta already in seconds).
const SPRING_OMEGA = 11
const SPRING_ZETA = 1
const SPRING_K = SPRING_OMEGA * SPRING_OMEGA
const SPRING_C = 2 * SPRING_ZETA * SPRING_OMEGA
const REST_ANGLE_EPS = 0.1 // deg — close enough to snap to target
const REST_VEL_EPS = 0.4 // deg/s

// Per-glyph spring state. `committed` locks the chosen direction/face for the
// whole hover cycle; it is released only once fully back at rest (see _tick), so
// rapid re-hovers reuse the same axis/face rather than switching mid-flight.
type GlyphState = {
  hit: HTMLElement
  cube: HTMLElement
  accent: HTMLElement
  curX: number
  curY: number
  velX: number
  velY: number
  targetX: number
  targetY: number
  committed: boolean
  commitX: number
  commitY: number
  hovering: boolean
  moving: boolean
  lastIdx: number
}

export class HeroTitleCubes {
  private _section: HTMLElement
  private _title: HTMLElement | null = null
  private _originalHTML = ""
  private _glyphs: GlyphState[] = []
  private _stateOf = new WeakMap<HTMLElement, GlyphState>()
  private _ticking = false
  private _built = false
  private _hoverMql: MediaQueryList | null = null
  private _reducedMotionMql: MediaQueryList | null = null

  /* ---------------------------------- main ---------------------------------- */
  constructor(section: HTMLElement) {
    this._section = section
  }

  init() {
    const title = queryOrNull<HTMLElement>("[data-hero-title]", this._section)
    if (!title) return
    this._title = title

    this._hoverMql = window.matchMedia("(hover: hover)")
    this._reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)")
    this._hoverMql.addEventListener("change", this._sync)
    this._reducedMotionMql.addEventListener("change", this._sync)

    this._sync()
  }

  private _sync = () => {
    const shouldEnable = !!this._hoverMql?.matches && !this._reducedMotionMql?.matches
    if (shouldEnable && !this._built) this._build()
    else if (!shouldEnable && this._built) this._teardownCubes()
  }

  /* -------------------------------- build/split ------------------------------- */
  private _build = () => {
    const title = this._title
    if (!title || this._built) return

    this._originalHTML = title.innerHTML
    title.setAttribute("aria-label", (title.textContent ?? "").replace(/\s+/g, " ").trim())

    const frag = document.createDocumentFragment()

    title.childNodes.forEach((node) => {
      if (node.nodeType !== Node.TEXT_NODE) {
        // preserve non-text nodes such as the responsive <br>
        frag.appendChild(node.cloneNode(true))
        return
      }

      for (const ch of node.textContent ?? "") {
        if (ch === " ") {
          frag.appendChild(document.createTextNode(" "))
          continue
        }
        frag.appendChild(this._buildGlyph(ch))
      }
    })

    title.replaceChildren(frag)
    this._built = true
  }

  // Builds one glyph as: hit (stable z=0 hover target, own perspective)
  //   > depth (constant -depth/2 offset) > cube (spring rotates) > front + accent.
  private _buildGlyph = (ch: string): HTMLElement => {
    const hit = document.createElement("span")
    hit.setAttribute("aria-hidden", "true")
    hit.style.display = "inline-block"
    hit.style.position = "relative"
    hit.style.perspective = "1000px"
    hit.style.padding = `${GLYPH_PAD_Y} ${GLYPH_PAD_X}`
    hit.style.userSelect = "none"

    const depth = document.createElement("span")
    depth.style.display = "inline-block"
    depth.style.transformStyle = "preserve-3d"
    depth.style.transform = `translateZ(-${HALF_DEPTH})`

    const cube = document.createElement("span")
    cube.style.display = "inline-block"
    cube.style.position = "relative" // containing block for the absolute accent face
    cube.style.transformStyle = "preserve-3d"

    const front = document.createElement("span")
    front.style.display = "inline-block"
    front.style.backfaceVisibility = "hidden"
    front.style.transform = `translateZ(${HALF_DEPTH})`
    front.textContent = ch

    const accent = document.createElement("span")
    accent.style.position = "absolute"
    accent.style.inset = "0"
    accent.style.backfaceVisibility = "hidden"
    accent.style.color = "var(--color-brand-green)"
    accent.style.transform = TITLE_TUMBLES[0].face // resting: edge-on, hidden
    accent.textContent = ch

    cube.append(front, accent)
    depth.appendChild(cube)
    hit.appendChild(depth)

    const state: GlyphState = {
      hit,
      cube,
      accent,
      curX: 0,
      curY: 0,
      velX: 0,
      velY: 0,
      targetX: 0,
      targetY: 0,
      committed: false,
      commitX: 0,
      commitY: 0,
      hovering: false,
      moving: false,
      lastIdx: -1,
    }
    this._glyphs.push(state)
    this._stateOf.set(hit, state)
    hit.addEventListener("pointerenter", this._onEnter)
    hit.addEventListener("pointerleave", this._onLeave)

    return hit
  }

  /* -------------------------------- entrance -------------------------------- */
  // Page-load reveal: each letter flips in from edge-on to facing the viewer.
  // Returns a timeline the caller drops into the master entrance timeline, or
  // null when the cubes aren't built (touch / reduced-motion) so the caller can
  // fall back to a plain reveal of the whole title.
  //
  // The flip is on the Y axis. The spring hover-driver is idle during the
  // entrance, so GSAP can own `cube.style.transform` here; on the first hover
  // afterwards the spring overwrites it from its own (0,0) rest state, so there
  // is no conflict. Accent faces are hidden for the duration to avoid any green
  // edge-flash while the cubes are mid-rotation.
  animateIn(): gsap.core.Timeline | null {
    if (!this._built || !this._glyphs.length) return null

    const cubes = this._glyphs.map((g) => g.cube)
    const accents = this._glyphs.map((g) => g.accent)

    gsap.set(accents, { autoAlpha: 0 })
    gsap.set(cubes, { rotationX: 0, rotationY: 90, transformOrigin: "50% 50%" })
    cubes.forEach((cube) => {
      cube.style.willChange = "transform"
    })

    const tl = gsap.timeline({
      onComplete: () => {
        cubes.forEach((cube) => {
          cube.style.willChange = ""
          // hand control back to the spring driver from a clean rest state
          cube.style.transform = "rotateX(0deg) rotateY(0deg)"
        })
        gsap.set(accents, { autoAlpha: 1 })
      },
    })
    tl.to(cubes, { rotationY: 0, duration: 0.7, ease: "power3.out", stagger: 0.04 }, 0)
    return tl
  }

  /* --------------------------------- handlers -------------------------------- */
  private _onEnter = (e: Event) => {
    const state = this._stateOf.get(e.currentTarget as HTMLElement)
    if (!state) return

    state.hovering = true

    // Commit to one random direction per hover cycle. While committed (mid-turn
    // or mid-return) a re-hover reuses it, so the spring just re-targets the same
    // face — no axis switch or accent-face jump.
    if (!state.committed) {
      let idx = Math.floor(Math.random() * TITLE_TUMBLES.length)
      if (idx === state.lastIdx) idx = (idx + 1) % TITLE_TUMBLES.length
      state.lastIdx = idx
      const tumble = TITLE_TUMBLES[idx]
      state.accent.style.transform = tumble.face
      state.commitX = tumble.rotationX
      state.commitY = tumble.rotationY
      state.committed = true
    }

    state.targetX = state.commitX
    state.targetY = state.commitY
    state.cube.style.willChange = "transform"
    state.hit.style.zIndex = "1" // lift above neighbours during the turn
    this._wake(state)
  }

  private _onLeave = (e: Event) => {
    const state = this._stateOf.get(e.currentTarget as HTMLElement)
    if (!state) return

    state.hovering = false
    state.targetX = 0
    state.targetY = 0
    this._wake(state)
  }

  /* ---------------------------------- spring --------------------------------- */
  private _wake = (state: GlyphState) => {
    state.moving = true
    if (this._ticking) return
    this._ticking = true
    RAFCollection.add(this._tick)
  }

  private _tick = (dt: number) => {
    let anyMoving = false

    for (const s of this._glyphs) {
      if (!s.moving) continue

      const settled =
        Math.abs(s.curX - s.targetX) < REST_ANGLE_EPS &&
        Math.abs(s.curY - s.targetY) < REST_ANGLE_EPS &&
        Math.abs(s.velX) < REST_VEL_EPS &&
        Math.abs(s.velY) < REST_VEL_EPS

      if (settled) {
        s.curX = s.targetX
        s.curY = s.targetY
        s.velX = 0
        s.velY = 0
        s.moving = false
        this._apply(s)

        // fully back at rest with no hover: release the cycle so the next hover
        // re-randomises, and drop the GPU hint / z-index lift.
        if (!s.hovering && s.targetX === 0 && s.targetY === 0) {
          s.committed = false
          s.cube.style.willChange = ""
          s.hit.style.zIndex = ""
        }
        continue
      }

      // semi-implicit Euler integration of a critically-damped spring
      s.velX += (-SPRING_K * (s.curX - s.targetX) - SPRING_C * s.velX) * dt
      s.curX += s.velX * dt
      s.velY += (-SPRING_K * (s.curY - s.targetY) - SPRING_C * s.velY) * dt
      s.curY += s.velY * dt
      this._apply(s)
      anyMoving = true
    }

    if (!anyMoving) this._stopTicking()
  }

  private _apply = (s: GlyphState) => {
    s.cube.style.transform = `rotateX(${s.curX}deg) rotateY(${s.curY}deg)`
  }

  private _stopTicking = () => {
    if (!this._ticking) return
    this._ticking = false
    RAFCollection.remove(this._tick)
  }

  /* --------------------------------- teardown -------------------------------- */
  private _teardownCubes = () => {
    const title = this._title
    if (!title) return

    this._stopTicking()
    this._glyphs.forEach((s) => {
      s.hit.removeEventListener("pointerenter", this._onEnter)
      s.hit.removeEventListener("pointerleave", this._onLeave)
    })

    if (this._originalHTML) title.innerHTML = this._originalHTML
    title.removeAttribute("aria-label")

    this._glyphs = []
    this._stateOf = new WeakMap()
    this._built = false
  }

  destroy() {
    this._hoverMql?.removeEventListener("change", this._sync)
    this._reducedMotionMql?.removeEventListener("change", this._sync)
    this._hoverMql = null
    this._reducedMotionMql = null

    this._teardownCubes()
    this._title = null
    this._originalHTML = ""
  }
}
