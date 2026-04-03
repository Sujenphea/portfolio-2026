import { BaseDomManager } from "./BaseDomManager"
import { HomeDomManager } from "./HomeDomManager"

type DomManagerFactory = (root: HTMLElement) => BaseDomManager

/**
 * Central registry + lifecycle controller for page-specific DOM managers.
 * Keeps HTML logic separate from Three.js renderers.
 */
export class PageDomController {
  private factories: Record<string, DomManagerFactory> = {
    "": (root) => new HomeDomManager(root),
  }

  private currentManager: BaseDomManager | null = null
  private currentPath: string | null = null
  private currentRoot: HTMLElement | null = null

  /* ---------------------------------- main ---------------------------------- */
  /**
   * Register a DOM manager factory for a route path.
   */
  register(path: string, factory: DomManagerFactory) {
    this.factories[path] = factory
  }

  /**
   * Mount the DOM manager for a given path and root element.
   */
  mount(path: string, root: HTMLElement): BaseDomManager | null {
    // no-op if the same route is already active with the same root
    if (this.currentPath === path && this.currentManager && this.currentRoot === root) {
      return this.currentManager
    }

    this.destroyCurrent()

    const factory = this.factories[path]
    if (!factory) {
      this.currentManager = null
      this.currentPath = path
      return null
    }

    this.currentManager = factory(root)
    this.currentManager.init()
    this.currentPath = path
    this.currentRoot = root
    return this.currentManager
  }

  /**
   * Trigger the transition-in animation for the current manager.
   */
  transitionIn() {
    this.currentManager?.transitionIn()
  }

  /**
   * Destroy the active DOM manager, if any.
   */
  destroyCurrent() {
    this.currentManager?.destroy()
    this.currentManager = null
    this.currentPath = null
    this.currentRoot = null
  }

  /**
   * Clean up everything.
   */
  destroy() {
    this.destroyCurrent()
    this.factories = {}
  }
}
