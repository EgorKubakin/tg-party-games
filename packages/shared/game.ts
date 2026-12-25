import { z } from 'zod'

import { ids } from '../../tusa/packages/games/src/model.ts'
import type { start } from '../../tusa/packages/games/src/index.ts'

export const CLASSIC_GAME_IDS = ids
export type ClassicGameId = typeof CLASSIC_GAME_IDS[number]
export const ARCADE_GAME_IDS = ['harbor-duel', 'catapult-duel', 'puck-duel'] as const
export type ArcadeGameId = typeof ARCADE_GAME_IDS[number]
export const GAME_IDS = [...CLASSIC_GAME_IDS, ...ARCADE_GAME_IDS] as const
export type GameId = typeof GAME_IDS[number]
type LegacySimulation = ReturnType<typeof start>
export type Simulation = Omit<LegacySimulation, 'view'> & {
  view(): { id: GameId; ms: number; done: boolean; scores: number[]; scene: Record<string, unknown> }
}
export interface ArenaGame {
  id: GameId
  title: string
  rules: string
  action: string
  directions: boolean
  duration: number
  create(seed: number, players: number): Simulation
}

export const id = z.string().min(1).max(64)
export const arena = z.strictObject({
  seats: z.array(id).min(2).max(4),
  action: z.string().min(1).max(64),
  directions: z.boolean(),
  ms: z.int().nonnegative(),
  scores: z.array(z.int()).min(2).max(4),
  scene: z.record(z.string(), z.unknown()),
})
export type Arena = z.infer<typeof arena>
export type Control = { x: number; y: number; held: boolean }

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4
export const ROUNDS = 7
export const INTRO_MS = 5_000
export const ROUND_MS = 20_000
export const RESULTS_MS = 5_000
export const RECONNECT_MS = 30_000
export const POINTS_BY_PLACE = [3, 2, 1, 0] as const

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

export type Game = ArenaGame | ButtonGame
export interface ButtonGame {
  id: GameId
  title: string
  rules: string
  start(seed: number): Engine
}
