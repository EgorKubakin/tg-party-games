export interface OnlineHarborRacer {
  lane: number
  score: number
  hit?: number
  dodge?: number
}
export interface OnlineHarborBarrier {
  id: string | number
  player: number
  lane: number
  at: number
}
export interface OnlineHarborView {
  racers: readonly OnlineHarborRacer[]
  barriers: readonly OnlineHarborBarrier[]
  elapsed: number
}
export function createOnlineHarbor(mount: HTMLElement, selfSeat: number): (view: OnlineHarborView) => void
