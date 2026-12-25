export interface OnlineCatapultArcher {
  score: number
  power: number
  goal: number
  starts: number
  ready: number
  shot: { power: number; launched: number; until: number; hit: boolean; goal: number } | null
}
export interface OnlineCatapultView {
  elapsed: number
  archers: readonly OnlineCatapultArcher[]
}
export function createOnlineCatapult(mount: HTMLElement, selfSeat: number): (view: OnlineCatapultView) => void
