export type Transition = {
  transitionIn?: () => Promise<void>
  transitionOut?: () => Promise<void>
}
