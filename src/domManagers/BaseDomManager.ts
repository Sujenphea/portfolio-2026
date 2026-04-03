export abstract class BaseDomManager {
  constructor(protected root: HTMLElement) {}

  /**
   * Called right after the route DOM is mounted.
   */
  init(): void {
    // no-op by default
  }

  /**
   * Called to animate the page content in.
   */
  transitionIn(): void {
    // no-op by default
  }

  /**
   * Cleanup any listeners or timers.
   */
  destroy(): void {
    // no-op by default
  }
}
