import { RAFCollection } from "../utils/RAFCollection"
import { BaseDomManager } from "./BaseDomManager"

export class HomeDomManager extends BaseDomManager {
  private cleanupFn: (() => void) | null = null

  /* ---------------------------------- main ---------------------------------- */
  init(): void {
    // post update
    RAFCollection.add(this.update)
  }

  private update = () => {}

  resize(): void {}

  transitionIn(): void {}

  destroy(): void {
    this.cleanupFn?.()
    this.cleanupFn = null
    RAFCollection.remove(this.update)
  }
}
