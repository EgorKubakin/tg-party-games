export const ids = [
  'ice',
  'gold',
  'heat',
  'bomb',
  'paint',
  'space',
  'reaction',
  'tower',
  'lava',
  'fish',
  'football',
  'maze',
] as const
export type Id = (typeof ids)[number]
export type Mode = 'solo' | 'teams'
export type Control = { x: number; y: number; held: boolean; tap: boolean; tapDirection?: Point }
export type Point = { x: number; y: number }
export type Actor = Point & { vx: number; vy: number; alive: boolean; score: number }
export type Bot = { x: number; y: number; held: boolean }
export type Scene = Record<string, unknown>
export type Config = { n: number; mode: Mode; random: () => number }
export interface Game<S extends Scene = Scene> {
  /** Called once each 20ms. First call at 20. Return true to end. */
  tick(ms: number, controls: Control[]): boolean
  /** Public scene, free of private information. Safe to read, mutable data cloned by host. */
  view(): S
  scores(): number[]
  /** Only reads state. Applied before tick at ms. */
  bot(i: number, ms: number): Bot
}
export type Factory = (config: Config) => Game
export const dt = 0.02
export const idle = (): Bot => ({ x: 0, y: 0, held: false })
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function aim(a: Point, b: Point, held = false): Bot {
  const x = b.x - a.x,
    y = b.y - a.y,
    len = Math.hypot(x, y) || 1
  return { x: x / len, y: y / len, held }
}
export const actor = (x: number, y: number): Actor => ({ x, y, vx: 0, vy: 0, alive: true, score: 0 })
/** Player 1 left, 2 right, 3 top, 4 bottom with 2 or 4 players */
export function ring(n: number, r: number, cx = 480, cy = 300): Actor[] {
  return Array.from({ length: n }, (_, i) => {
    const a = n === 4 ? [Math.PI, 0, -Math.PI / 2, Math.PI / 2][i] : Math.PI + (i * 2 * Math.PI) / n
    return actor(cx + r * Math.cos(a), cy + r * Math.sin(a))
  })
}
