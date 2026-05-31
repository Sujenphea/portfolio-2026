import gsap from "gsap"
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
    const shouldEnable = !!this._hoverMql?.matches && !!this._desktopMql?.matches && !this._reducedMotionMql?.matches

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

export class HeroTitleCubes {
  private _section: HTMLElement
  private _title: HTMLElement | null = null
  private _originalHTML = ""
  private _hits: HTMLElement[] = []
  private _cubeOf = new WeakMap<HTMLElement, HTMLElement>()
  private _accentOf = new WeakMap<HTMLElement, HTMLElement>()
  private _lastTumble = new WeakMap<HTMLElement, number>()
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

    const hits: HTMLElement[] = []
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
        const hit = this._buildGlyph(ch)
        frag.appendChild(hit)
        hits.push(hit)
      }
    })

    title.replaceChildren(frag)
    this._hits = hits
    this._built = true
  }

  // Builds one glyph as: hit (stable z=0 hover target, own perspective)
  //   > depth (constant -depth/2 offset) > cube (GSAP rotates) > front + accent.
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

    gsap.set(cube, { rotationX: 0, rotationY: 0 })
    this._cubeOf.set(hit, cube)
    this._accentOf.set(hit, accent)
    hit.addEventListener("pointerenter", this._onEnter)
    hit.addEventListener("pointerleave", this._onLeave)

    return hit
  }

  /* --------------------------------- handlers -------------------------------- */
  private _onEnter = (e: Event) => {
    const hit = e.currentTarget as HTMLElement
    const cube = this._cubeOf.get(hit)
    const accent = this._accentOf.get(hit)
    if (!cube || !accent) return

    // pick a random tumble, avoiding an immediate repeat
    const prev = this._lastTumble.get(hit)
    let idx = Math.floor(Math.random() * TITLE_TUMBLES.length)
    if (idx === prev) idx = (idx + 1) % TITLE_TUMBLES.length
    this._lastTumble.set(hit, idx)

    const tumble = TITLE_TUMBLES[idx]
    accent.style.transform = tumble.face
    cube.style.willChange = "transform"
    hit.style.zIndex = "1" // lift above neighbours during the turn
    gsap.to(cube, {
      rotationX: tumble.rotationX,
      rotationY: tumble.rotationY,
      duration: 0.55,
      ease: "power3.out",
      overwrite: true,
    })
  }

  private _onLeave = (e: Event) => {
    const hit = e.currentTarget as HTMLElement
    const cube = this._cubeOf.get(hit)
    if (!cube) return

    gsap.to(cube, {
      rotationX: 0,
      rotationY: 0,
      duration: 0.5,
      ease: "power3.inOut",
      overwrite: true,
      onComplete: () => {
        cube.style.willChange = ""
        hit.style.zIndex = ""
      },
    })
  }

  /* --------------------------------- teardown -------------------------------- */
  private _teardownCubes = () => {
    const title = this._title
    if (!title) return

    if (this._hits.length) {
      const cubes = this._hits.map((h) => this._cubeOf.get(h)).filter((c): c is HTMLElement => !!c)
      if (cubes.length) gsap.killTweensOf(cubes)
      this._hits.forEach((hit) => {
        hit.removeEventListener("pointerenter", this._onEnter)
        hit.removeEventListener("pointerleave", this._onLeave)
      })
    }

    if (this._originalHTML) title.innerHTML = this._originalHTML
    title.removeAttribute("aria-label")

    this._hits = []
    this._cubeOf = new WeakMap()
    this._accentOf = new WeakMap()
    this._lastTumble = new WeakMap()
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
