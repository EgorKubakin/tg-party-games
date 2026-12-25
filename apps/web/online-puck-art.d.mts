export interface OnlinePuckScene {
  elapsed: number
  x: number
  y: number
  vx: number
  vy: number
  serveAt: number
  toward: 0 | 1
  defender: number
  swings: readonly number[]
  scores: readonly number[]
  flash: number
}
export function createOnlinePuck(mount: HTMLElement, selfSeat: number): (scene: OnlinePuckScene) => void
