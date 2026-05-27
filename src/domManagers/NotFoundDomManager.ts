import gsap from "gsap"
import { SplitText } from "gsap/SplitText"
import { BaseDomManager } from "./BaseDomManager"

gsap.registerPlugin(SplitText)

const IMAGES = [
  "/images/image-4odmGDqrQSQUkLmtIO3qisLYdL9DFg.webp",
  "/images/image-AGLgnwhPy2LmmXVbBR8tXEJ0aYzo5u.webp",
  "/images/image-EzQNCCV8X3VrL96zWUgjNlxbjPuTiK.webp",
  "/images/image-gc7Ny5K8bI4ufLMNokakrAy5FBhSum.webp",
  "/images/image-Gicz9sguzBvs6Kcb5dCJwRUERtXV2T.webp",
  "/images/image-GQTSZB6MR9TerpFZ3MJ5EiKuJ98LxK.webp",
  "/images/image-npmUWuLEyeMRcbmYejuVKSVLrIGQpd.webp",
  "/images/image-xy9uHHP7BPHjl3gy9HLHZ7xxiQbPgl.webp",
  "/images/image-1HP4rCZNjiE2iBfgjbGRXLZu4JMJ8v.webp",
]

const SPAWN_DIST = 100 // px distance between spawns
const IMG_SIZE = 80

export class NotFoundDomManager extends BaseDomManager {
  private _container: HTMLElement | null = null
  private _imgIndex = 0
  private _lastX = -9999
  private _lastY = -9999
  private _onMouseMove: ((e: MouseEvent) => void) | null = null

  init(): void {
    // create cursor trail container inside the page root, behind content
    this._container = document.createElement("div")
    this._container.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden;"
    this.root.style.position = "relative"
    this.root.insertBefore(this._container, this.root.firstChild)

    this._onMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - this._lastX
      const dy = e.clientY - this._lastY
      if (dx * dx + dy * dy < SPAWN_DIST * SPAWN_DIST) return
      this._lastX = e.clientX
      this._lastY = e.clientY
      this.spawnImage(e.clientX, e.clientY)
    }
    document.addEventListener("mousemove", this._onMouseMove)
  }

  transitionIn(): void {
    const heading = this.root.querySelector("h1")
    const desc = this.root.querySelector("p")
    const links = this.root.querySelector("[data-404-links]")

    const tl = gsap.timeline()

    if (heading) {
      const split = new SplitText(heading, { type: "chars" })
      gsap.set(split.chars, { display: "inline-block", opacity: 0, y: 20 })
      tl.to(split.chars, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        ease: "power2.out",
        stagger: 0.03,
      })
    }

    if (desc) {
      gsap.set(desc, { opacity: 0, y: 15 })
      tl.to(desc, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, "-=0.4")
    }

    if (links) {
      gsap.set(links, { opacity: 0, y: 15 })
      tl.to(links, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, "-=0.3")
    }
  }

  private spawnImage(x: number, y: number) {
    if (!this._container) return

    const img = document.createElement("img")
    img.src = IMAGES[this._imgIndex % IMAGES.length]
    this._imgIndex++
    img.style.cssText = `
      position:absolute;
      left:${x - IMG_SIZE / 2}px;
      top:${y - IMG_SIZE / 2}px;
      width:${IMG_SIZE}px;
      height:${IMG_SIZE}px;
      object-fit:contain;
      pointer-events:none;
    `
    this._container.appendChild(img)

    gsap.fromTo(
      img,
      { scale: 0, opacity: 0, rotateY: -90 },
      {
        scale: 1,
        opacity: 1,
        rotateY: 0,
        duration: 0.5,
        ease: "back.out(2)",
        onComplete: () => {
          gsap.to(img, {
            scale: 0.8,
            opacity: 0,
            duration: 0.4,
            delay: 0.6,
            ease: "power2.in",
            onComplete: () => img.remove(),
          })
        },
      }
    )
  }

  destroy(): void {
    if (this._onMouseMove) {
      document.removeEventListener("mousemove", this._onMouseMove)
      this._onMouseMove = null
    }
    if (this._container) {
      this._container.remove()
      this._container = null
    }
  }
}
