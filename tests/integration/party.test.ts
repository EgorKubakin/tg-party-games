import { games } from '../../packages/games/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Party, type Peer } from '../../apps/server/party.ts'
import {
  INTRO_MS, RECONNECT_MS, RESULTS_MS, ROUND_MS, ROUNDS, serverMessage,
  type ClientMessage, type Room, type ServerMessage,
} from '../../packages/shared/index.ts'
import { catalog, epoch } from './support.ts'

class Player implements Peer {
  id: string
  party: Party
  room: Room | null = null
  errors: string[] = []
  states = 0
  closed = false
  constructor(party: Party, id: string, time: number) {
    this.party = party
    this.id = id
    party.connect({ id, name: id, startCode: null }, this, time)
  }
  send(raw: ServerMessage) {
    const message = serverMessage.parse(raw)
    if (message.type === 'state') {
      this.room = message.room
      this.states++
    }
    if (message.type === 'error') this.errors.push(message.code)
  }
  close() { this.closed = true }
  act(msg: ClientMessage, now = epoch) { this.party.receive(this.id, this, msg, now) }
  disconnect(now: number) { this.party.disconnect(this.id, this, now) }
  snapshot() { assert.ok(this.room); return this.room }
  hit(seq: number, time: number, task: string, roundId = this.snapshot().roundId!) {
    this.act({ type: 'press', task, button: 'hit', seq, roundId }, time)
  }
}

function setup(count: number, games = catalog, dev = true) {
  const party = new Party(games, dev)
  const host = new Player(party, 'p1', epoch)
  host.act({ type: 'create' })
  const code = host.snapshot().code
  const others = Array.from({ length: count - 1 }, (_, i) => new Player(party, 'p' + (i + 2), epoch))
  for (const p of others) p.act({ type: 'join', code })
  const players = [host, ...others]
  const start = () => {
    for (const p of players) p.act({ type: 'ready', value: true })
    host.act({ type: 'start' })
  }
  return { party, host, guest: others[0]!, players, start, code }
}
const begin = epoch + INTRO_MS
const end = begin + ROUND_MS
const duration = INTRO_MS + ROUND_MS + RESULTS_MS

test('capacity, required readiness, host privileges and lobby departure', () => {
  const { host, guest, players } = setup(5)
  assert.deepEqual(players[4]!.errors, ['FULL'])
  host.act({ type: 'start' })
  guest.act({ type: 'start' })
  assert.deepEqual(host.errors, ['NOT_READY'])
  assert.deepEqual(guest.errors, ['FORBIDDEN'])
  guest.act({ type: 'ready', value: true })
  host.act({ type: 'leave' })
  assert.equal(guest.snapshot().hostId, guest.id)
  assert.ok(guest.snapshot().players.every(p => !p.ready))
  assert.equal(host.room, null)
})

test('incomplete catalog: never start empty, allow one game only in development', () => {
  for (const count of [0, 1, 5, 11]) {
    const match = setup(2, catalog.slice(0, count), count === 0)
    match.start()
    assert.equal(match.host.errors.at(-1), 'NOT_READY')
  }
  const local = setup(2, catalog.slice(0, 1))
  local.start()
  local.party.tick(epoch + duration)
  assert.equal(local.host.snapshot().phase, 'finished')
  assert.throws(() => new Party([catalog[0]!, catalog[0]!], true))
})

test('exact boundaries, stale commands, personal boards, timed view and one award', () => {
  const { party, host, guest, start } = setup(2)
  start()
  host.hit(1, begin - 1, '0')
  party.tick(begin)
  assert.deepEqual(host.snapshot().board, guest.snapshot().board)
  host.hit(1, begin, '0')
  host.hit(1, begin + 1, '1')
  host.hit(2, begin + 2, '0')
  host.hit(3, begin + 3, '1', 'old')
  assert.equal(host.snapshot().lastSeq, 2)
  assert.equal(host.snapshot().board?.task, '1')
  assert.equal(guest.snapshot().board?.task, '0')
  const before = guest.states
  party.tick(begin + 499)
  assert.equal(guest.states, before)
  party.tick(begin + 500)
  assert.equal(guest.snapshot().board?.hint, 'B')
  host.hit(4, end - 1, '1')
  host.hit(5, end, '2')
  party.tick(end + 1)
  assert.equal(host.snapshot().phase, 'results')
  assert.equal(host.snapshot().results[0]?.score, 2)
  assert.equal(host.snapshot().players[0]?.total, 3)
  assert.equal(guest.snapshot().players[1]?.total, 2)
  assert.equal(host.errors.filter(code => code === 'INVALID').length, 4)
})

test('five distinct games, ties, finished ranking, rematch and no mid-match joins', () => {
  const { party, host, start, code } = setup(4, catalog, false)
  start()
  const visitor = new Player(party, 'extra', epoch)
  visitor.act({ type: 'join', code })
  assert.equal(visitor.errors.at(-1), 'BUSY')
  const ids = new Set()
  const rounds = new Set()
  for (let i = 0; i < ROUNDS; i++) {
    party.tick(epoch + duration * i)
    const snapshot = host.snapshot()
    assert.equal(snapshot.phase, 'intro')
    assert.equal(snapshot.round, i + 1)
    ids.add(snapshot.game)
    rounds.add(snapshot.roundId)
    party.tick(end + duration * i)
    assert.ok(host.snapshot().results.every(row => row.earned === 3 && row.place === 1))
  }
  assert.equal(ids.size, ROUNDS)
  assert.equal(rounds.size, ROUNDS)
  const time = epoch + ROUNDS * duration
  party.tick(time)
  assert.equal(host.snapshot().phase, 'finished')
  assert.ok(host.snapshot().players.every(p => p.total === 15))
  host.act({ type: 'rematch' }, time)
  assert.equal(host.snapshot().phase, 'lobby')
  assert.ok(host.snapshot().players.every(p => p.total === 0 && !p.ready))
})

test('socket replacement, stale close, recovery and release at the reservation deadline', () => {
  const { party, host, guest, start } = setup(2)
  start()
  host.hit(1, begin, '0')
  const next = new Player(party, host.id, begin + 1)
  assert.equal(host.closed, true)
  host.disconnect(begin + 2)
  host.act({ type: 'leave' }, begin + 3)
  next.disconnect(begin + 4)
  assert.equal(guest.snapshot().players[0]?.online, false)
  const back = new Player(party, host.id, begin + 500)
  assert.equal(back.snapshot().lastSeq, 1)
  assert.equal(back.snapshot().board?.task, '1')
  assert.equal(back.snapshot().endsAt, end)
  back.disconnect(begin + 600)
  const expiry = begin + 600 + RECONNECT_MS
  party.tick(expiry - 1)
  assert.equal(guest.snapshot().phase, 'playing')
  party.tick(expiry)
  assert.equal(guest.snapshot().phase, 'finished')
  assert.equal(guest.snapshot().hostId, guest.id)
  assert.equal(new Player(party, host.id, expiry).room, null)
  guest.act({ type: 'rematch' }, expiry)
  assert.equal(guest.snapshot().players.length, 1)
  guest.disconnect(expiry)
  party.tick(expiry + RECONNECT_MS)
  assert.equal(party.roomCount, 0)
})

test('leaving a three-player match freezes totals and permits a separate room', () => {
  const { party, host, guest, start } = setup(3)
  start()
  party.tick(end)
  host.act({ type: 'leave' }, end + 1)
  host.act({ type: 'create' }, end + 2)
  party.tick(end + duration)
  assert.equal(host.snapshot().phase, 'lobby')
  assert.equal(guest.snapshot().hostId, guest.id)
  assert.equal(guest.snapshot().players[0]?.total, 3)
  assert.equal(guest.snapshot().results.length, 2)
  assert.equal(party.roomCount, 2)
})

test('simultaneous disconnects clean up the room and a late resume cannot reclaim it', () => {
  const { party, players, start } = setup(3)
  start()
  for (const p of players) p.disconnect(begin)
  party.tick(begin + RECONNECT_MS + 1)
  assert.equal(party.roomCount, 0)
  assert.equal(new Player(party, 'p1', begin + RECONNECT_MS + 2).room, null)
})

test('after expiry only active players earn points; previous rounds stay intact', () => {
  const { party, host, guest, start } = setup(3)
  start()
  host.disconnect(begin)
  party.tick(end + duration)
  const snapshot = guest.snapshot()
  assert.equal(snapshot.hostId, guest.id)
  assert.equal(snapshot.players[0]?.total, 3)
  assert.deepEqual(snapshot.results.map(r => r.id), ['p2', 'p3'])
  assert.equal(snapshot.players[1]?.total, 6)
})

test('old game inputs cannot cross a round boundary', () => {
  const { party, host, start } = setup(2)
  start()
  party.tick(begin)
  const previous = host.snapshot().roundId!
  host.hit(1, begin, '0')
  party.tick(begin + duration)
  host.hit(1, begin + duration, '0', previous)
  assert.equal(host.snapshot().lastSeq, 0)
  host.hit(1, begin + duration, '0')
  assert.equal(host.snapshot().lastSeq, 1)
  assert.equal(host.snapshot().board?.task, '1')
})

test('validate every installed game against the server and the shared wire format', () => {
  // On the server-only branch the registry is empty and the lobby must not start.
  const selected = games.length ? games.map(g => [g]) : [[]]
  for (const list of selected) {
    const { party, host, guest, start } = setup(2, list)
    start()
    if (!list.length) {
      assert.equal(host.errors.at(-1), 'NOT_READY')
      continue
    }
    party.tick(begin)
    const board = host.snapshot().board!
    assert.deepEqual(board, guest.snapshot().board)
    const choice = board.buttons.find(b => !b.disabled)
    if (choice) host.act({
      type: 'press', task: board.task, button: choice.id, seq: 1, roundId: host.snapshot().roundId!,
    }, begin)
    party.tick(end - 1)
    party.tick(end)
    assert.equal(host.snapshot().results.length, 2)
    party.tick(epoch + duration)
    assert.equal(host.snapshot().phase, 'finished')
  }
})
