import type { Control } from '../../packages/shared/index.ts'

const tones = new Set(['neutral', 'go', 'wait', 'good', 'bad'])
type Tone = 'neutral' | 'go' | 'wait' | 'good' | 'bad'
type Player = { score?: number; status?: string; progress?: number }
export type OneButtonScene = {
  cue: string; tone: Tone; detail?: string; progress?: number
  target?: readonly [number, number]; players?: Player[]
}

const obj = (x: unknown) =>
  x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : undefined
const text = (x: unknown) => typeof x === 'string' ? x : undefined
const unit = (x: unknown) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : undefined

export function oneButtonScene(scene: Record<string, unknown>): OneButtonScene | undefined {
  const b = obj(scene.oneButton)
  const cue = text(b?.cue)
  if (!b || cue === undefined) return undefined
  const tone = typeof b.tone === 'string' && tones.has(b.tone) ? b.tone as Tone : 'neutral'
  const low = Array.isArray(b.target) ? unit(b.target[0]) : undefined
  const high = Array.isArray(b.target) ? unit(b.target[1]) : undefined
  const target = low !== undefined && high !== undefined && low <= high ? [low, high] as const : undefined
  const players = Array.isArray(b.players) ? b.players.slice(0, 4).map(value => {
    const p = obj(value)
    return {
      score: typeof p?.score === 'number' && Number.isSafeInteger(p.score) ? p.score : undefined,
      status: text(p?.status), progress: unit(p?.progress),
    }
  }) : undefined
  return { cue, tone, progress: unit(b.progress), detail: text(b.detail), target, players }
}

type Source = number | 'Space' | 'Enter' | 'virtual'

/** One owner at a time: finger, keyboard or accessibility click. */
export function oneButtonInput(send: (command: Control) => void, feedback: (held: boolean) => void) {
  let owner: Source | undefined
  function state(held: boolean) {
    feedback(held)
    send({ x: 0, y: 0, held })
  }
  function press(source: Source) {
    if (owner !== undefined) return false
    owner = source
    state(true)
    return true
  }
  function release(source?: Source) {
    if (owner === undefined || (source !== undefined && source !== owner)) return false
    owner = undefined
    state(false)
    return true
  }
  return {
    press, release,
    activate() { if (press('virtual')) release('virtual') },
  }
}
