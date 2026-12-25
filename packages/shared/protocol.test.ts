import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ERROR_CODES, GAME_IDS, CLASSIC_GAME_IDS, ARCADE_GAME_IDS, POINTS_BY_PLACE, ROUND_MS, ROUNDS, board, clientMessage, roomCode,
  serverMessage, type ClientMessage,
} from './index.ts'
import { fixtures, errors, examplePress } from './fixtures.ts'

test('all server examples survive the JSON round trip', () => {
  for (const msg of [...Object.values(fixtures), ...errors]) {
    assert.deepEqual(serverMessage.parse(JSON.parse(JSON.stringify(msg))), msg)
  }
  assert.deepEqual(errors.map(e => e.code), ERROR_CODES)
  assert.equal(errors.length, 9)
  assert.equal(new Set(CLASSIC_GAME_IDS).size, 12)
  assert.equal(new Set(GAME_IDS).size, 15)
  assert.deepEqual(GAME_IDS.slice(-3), [...ARCADE_GAME_IDS])
  assert.deepEqual(POINTS_BY_PLACE, [3, 2, 1, 0])
})

test('all client commands are accepted with their own fields', () => {
  const commands: ClientMessage[] = [
    { type: 'auth', initData: 'synthetic-only' }, { type: 'dev', id: 'local', name: 'Лис' },
    { type: 'create' }, { type: 'join', code: 'ABC234' }, { type: 'ready', value: true },
    { type: 'start' }, examplePress, { type: 'leave' }, { type: 'rematch' }, { type: 'ping', sentAt: 0 },
  ]
  for (const command of commands) assert.deepEqual(clientMessage.parse(command), command)
})

test('reject unknown or forged actions and invalid sequence numbers', () => {
  for (const msg of [
    null, [], { type: 'win' }, { type: 'start', hostId: 'p1' }, { type: 'ready', value: 1 },
    { type: 'auth', initData: '' }, { type: 'create', code: 'ABC234' }, { type: 'join', code: 'O12345' },
    ...[{ score: 9 }, { playerId: 'p2' }, { elapsedMs: 1 }, { seq: 0 }, { seq: 1.5 },
      { seq: Number.MAX_SAFE_INTEGER + 1 }, { task: '' }, { button: 2 }, { roundId: '' }]
      .map(extra => ({ ...examplePress, ...extra })),
  ]) assert.equal(clientMessage.safeParse(msg).success, false)
})

test('room codes exclude ambiguous symbols and require six uppercase characters', () => {
  for (const code of ['ABC234', 'HJNPZ9', '222222']) assert.ok(roomCode.safeParse(code).success)
  for (const code of ['ABC23', 'ABC2345', 'abc234', 'ABC23!', 'ABC23I', 'ABC23O', 'ABC230', 'ABC231'])
    assert.equal(roomCode.safeParse(code).success, false)
})

const playing = fixtures.playing.room
assert.ok(playing?.phase === 'playing')
const field = playing.board

test('playing example yields a valid choice and resume advances the sequence', () => {
  assert.equal(field.columns, 2)
  assert.equal(field.buttons.length, 4)
  assert.equal(playing.endsAt - playing.startsAt, ROUND_MS)
  assert.ok(examplePress.type === 'press')
  assert.equal(examplePress.roundId, playing.roundId)
  assert.equal(examplePress.task, field.task)
  assert.equal(field.buttons.find(b => b.id === examplePress.button)?.label, '15')
  const resume = fixtures.reconnect.room
  assert.ok(resume?.phase === 'playing')
  assert.equal(resume.roundId, playing.roundId)
  assert.notEqual(resume.board.task, field.task)
  assert.equal(resume.lastSeq, examplePress.seq)
  assert.equal(resume.endsAt, playing.endsAt)
})

test('board rejects invalid layout, duplicated IDs and private data', () => {
  for (const change of [
    { columns: 0 }, { columns: 5 }, { buttons: [...field.buttons, ...field.buttons] },
    { buttons: Array.from({ length: 17 }, (_, i) => ({ ...field.buttons[0], id: String(i) })) },
    { seed: 1 }, { answer: '15' },
  ]) assert.equal(board.safeParse({ ...field, ...change }).success, false)
})

test('reject inconsistent room membership, phase, timer and leaked fields', () => {
  for (const change of [
    { phase: 'intro' }, { board: null }, { round: ROUNDS + 1 }, { game: 'custom' }, { lastSeq: -1 },
    { startsAt: playing.endsAt }, { hostId: 'p5' }, { players: [] },
    { players: [...playing.players, { ...playing.players[0], id: 'p5' }] },
    { players: [playing.players[0], playing.players[0]] }, { roundId: null }, { seed: 3 },
  ]) {
    const message: unknown = { ...fixtures.playing, room: { ...playing, ...change } }
    assert.equal(serverMessage.safeParse(message).success, false)
  }
  assert.equal(serverMessage.safeParse({ type: 'error', code: 'UNKNOWN' }).success, false)
})

test('tie skips second place and awards both leaders three points', () => {
  const results = fixtures.tie.room?.results
  assert.ok(results?.length === 4)
  for (const row of results) {
    assert.equal(row.place, 1 + results.filter(r => r.score > row.score).length)
    assert.equal(row.earned, POINTS_BY_PLACE[row.place - 1])
  }
})

test('arena input accepts only bounded directions and server-assigned seats', () => {
  const cmd = { type: 'control', roundId: 'r1', seq: 1, x: -1, y: 1, held: false }
  assert.deepEqual(clientMessage.parse(cmd), cmd)
  for (const extra of [{ x: 1.01 }, { y: -2 }, { held: 'yes' }, { seat: 1 }, { seq: 0 }, { score: 3 }]) {
    assert.equal(clientMessage.safeParse({ ...cmd, ...extra }).success, false)
  }
})
