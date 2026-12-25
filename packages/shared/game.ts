import { z } from 'zod'

export const GAME_IDS = [
  'sum', 'odd', 'order', 'memory', 'arrows', 'pairs',
  'count', 'signal', 'mirror', 'majority', 'route', 'split',
] as const
export type GameId = typeof GAME_IDS[number]

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
export const ROUNDS = 5
export const INTRO_MS = 5_000
export const ROUND_MS = 20_000
export const RESULTS_MS = 5_000
export const RECONNECT_MS = 30_000
export const POINTS_BY_PLACE = [3, 2, 1, 0] as const

export const id = z.string().min(1).max(64)
export const press = z.strictObject({ task: id, button: id })
export type Press = z.infer<typeof press>

const button = z.strictObject({
  id,
  label: z.string().max(64),
  style: z.enum(['normal', 'accent', 'muted']),
  disabled: z.boolean(),
})

export const board = z.strictObject({
  task: id,
  prompt: z.string().max(256),
  hint: z.string().max(128),
  columns: z.int().min(1).max(4),
  buttons: z.array(button).max(16).refine(
    items => new Set(items.map(item => item.id)).size === items.length,
    'Duplicate button id',
  ),
})
export type Board = z.infer<typeof board>

// One private instance per player. Time is relative to the server's round start.
export interface Engine {
  view(elapsedMs: number): Board
  press(input: Press, elapsedMs: number): boolean
  score(elapsedMs: number): number
}

export interface Game {
  id: GameId
  title: string
  rules: string
  start(seed: number): Engine
}
