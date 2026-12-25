import { z } from 'zod'
import { GAME_IDS, MAX_PLAYERS, ROUNDS, arena, board, id, press } from './game.ts'

export const roomCode = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/)
const timestamp = z.int().nonnegative()
const name = z.string().trim().min(1).max(64)
const sequence = z.int().nonnegative()

export const clientMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('auth'), initData: z.string().min(1).max(8192) }),
  z.strictObject({ type: z.literal('dev'), id, name }),
  z.strictObject({ type: z.literal('create'), mode: z.literal('arcade').optional() }),
  z.strictObject({ type: z.literal('join'), code: roomCode }),
  z.strictObject({ type: z.literal('ready'), value: z.boolean() }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({
    type: z.literal('press'), roundId: id, seq: sequence.positive(), ...press.shape,
  }),
  z.strictObject({
    type: z.literal('control'), roundId: id, seq: sequence.positive(),
    x: z.number().min(-1).max(1), y: z.number().min(-1).max(1), held: z.boolean(),
  }),
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('rematch') }),
  z.strictObject({ type: z.literal('ping'), sentAt: timestamp }),
])
export type ClientMessage = z.infer<typeof clientMessage>

const player = z.strictObject({
  id, name, online: z.boolean(), ready: z.boolean(), total: z.int().nonnegative(),
})
const result = z.strictObject({
  id, score: z.int(), place: z.int().min(1).max(MAX_PLAYERS), earned: z.int().min(0).max(3),
})

const common = {
  mode: z.literal('arcade').optional(),
  matchRounds: z.int().min(2).max(3).optional(),
  code: roomCode,
  hostId: id,
  players: z.array(player).min(1).max(MAX_PLAYERS),
}
const active = {
  ...common,
  round: z.int().min(1).max(ROUNDS),
  roundId: id,
  game: z.enum(GAME_IDS),
  title: z.string().min(1),
  rules: z.string().min(1),
}
const pending = {
  ...active,
  startsAt: timestamp,
  endsAt: timestamp,
  results: z.array(result).max(0),
}
const complete = {
  ...active,
  startsAt: z.null(),
  board: z.null(),
  lastSeq: sequence,
  results: z.array(result).max(MAX_PLAYERS),
}

export const room = z.discriminatedUnion('phase', [
  z.strictObject({
    ...common, phase: z.literal('lobby'), round: z.literal(0),
    game: z.null(), roundId: z.null(), title: z.literal(''), rules: z.literal(''),
    startsAt: z.null(), endsAt: z.null(), board: z.null(),
    lastSeq: z.literal(0), results: z.array(result).max(0),
  }),
  z.strictObject({ ...pending, phase: z.literal('intro'), board: z.null(), lastSeq: z.literal(0) }),
  z.strictObject({ ...pending, phase: z.literal('playing'), board, arena: arena.optional(), lastSeq: sequence }),
  z.strictObject({ ...complete, phase: z.literal('results'), endsAt: timestamp }),
  z.strictObject({ ...complete, phase: z.literal('finished'), endsAt: z.null() }),
]).refine(snapshot => {
  const members = new Set(snapshot.players.map(p => p.id))
  return members.size === snapshot.players.length && members.has(snapshot.hostId)
    && snapshot.results.every(r => members.has(r.id))
    && new Set(snapshot.results.map(r => r.id)).size === snapshot.results.length
}, 'Invalid room membership').refine(snapshot =>
  snapshot.startsAt === null || snapshot.startsAt < snapshot.endsAt,
  'Round must end after it starts',
)
export type Room = z.infer<typeof room>

export const ERROR_CODES = [
  'AUTH', 'INVALID', 'NOT_FOUND', 'FULL', 'BUSY', 'FORBIDDEN',
  'NOT_READY', 'RATE_LIMIT', 'EXPIRED',
] as const
export type ErrorCode = typeof ERROR_CODES[number]

export const serverMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('welcome'), selfId: id, startCode: roomCode.nullable() }),
  z.strictObject({ type: z.literal('state'), now: timestamp, room: room.nullable() }),
  z.strictObject({ type: z.literal('pong'), sentAt: timestamp, now: timestamp }),
  z.strictObject({ type: z.literal('error'), code: z.enum(ERROR_CODES) }),
])
export type ServerMessage = z.infer<typeof serverMessage>
