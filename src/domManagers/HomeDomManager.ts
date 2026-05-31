import { ButtonLinkAnim, setupButtonLinks } from "../components/ButtonLink"
import { RAFCollection } from "../utils/RAFCollection"
import { BaseDomManager } from "./BaseDomManager"

export class HomeDomManager extends BaseDomManager {
  private buttonLinks: ButtonLinkAnim[] = []

  /* ---------------------------------- main ---------------------------------- */
  init(): void {
    this.buttonLinks = setupButtonLinks(this.root)

    // post update
    RAFCollection.add(this.update)
  }

  private update = () => {}

  resize(): void {}

  destroy(): void {
    this.buttonLinks.forEach((b) => b.destroy())
    this.buttonLinks = []
    RAFCollection.remove(this.update)
  }
}
