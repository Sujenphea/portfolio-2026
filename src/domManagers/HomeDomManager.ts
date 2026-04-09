import { RAFCollection } from "../utils/RAFCollection"
import { BaseDomManager } from "./BaseDomManager"

export class HomeDomManager extends BaseDomManager {
  /* ---------------------------------- main ---------------------------------- */
  init(): void {
    // post update
    RAFCollection.add(this.update)
  }

  private update = () => {}

  resize(): void {}

  destroy(): void {
    RAFCollection.remove(this.update)
  }
}
