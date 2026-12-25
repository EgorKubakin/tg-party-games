import { games, classicGames } from '../../packages/games/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Party, type Peer } from '../../apps/server/party.ts'
import {
  INTRO_MS, RECONNECT_MS, RESULTS_MS, ROUND_MS, ROUNDS, serverMessage,
  type ClientMessage, type Game, type Room, type ServerMessage,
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

function setup(count: number, games: readonly Game[] = catalog, dev = true) {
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

test('seven distinct games, ties, finished ranking, rematch and no mid-match joins', () => {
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
  assert.ok(host.snapshot().players.every(p => p.total === ROUNDS * 3))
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

for (const game of classicGames) {
  test(game.id + ' shares an arena, validates controls and ends with identical standings', () => {
    for (const n of [2, 3, 4]) {
      const { party, host, guest, start, players } = setup(n, [game])
      start()
      party.tick(begin)
      const snap = host.snapshot()
      assert.ok(snap.phase === 'playing' && snap.arena)
      assert.equal(snap.endsAt - snap.startsAt, game.duration)
      assert.deepEqual(snap.arena.seats, players.map(p => p.id))
      assert.equal(snap.arena.scores.length, n)
      if (game.id === 'football') assert.equal(snap.arena.scene.teams, n === 4)
      const action = { type: 'control', x: 1, y: 0, held: true, seq: 1, roundId: snap.roundId } as const
      host.act(action, begin)
      host.act(action, begin)
      guest.act({ ...action, roundId: 'stale' }, begin)
      assert.deepEqual(host.errors, ['INVALID'])
      assert.deepEqual(guest.errors, ['INVALID'])
      party.tick(begin + 200)
      const moved = host.snapshot()
      assert.ok(moved.phase === 'playing' && moved.arena)
      assert.equal(moved.lastSeq, 1)
      assert.equal(moved.arena.ms, 200)
      assert.ok(!JSON.stringify(moved.arena).includes('"seed"'))
      for (const p of players.slice(1)) {
        const view = p.snapshot()
        assert.ok(view.phase === 'playing')
        assert.deepEqual(view.arena, moved.arena)
        assert.equal(view.lastSeq, 0)
      }
      host.act({ ...action, seq: 2, x: 0, held: false }, begin + 201)
      for (let t = 500; t <= game.duration && host.snapshot().phase === 'playing'; t += 500) party.tick(begin + t)
      const result = host.snapshot()
      assert.ok(result.phase === 'results')
      assert.equal(result.results.length, n)
      for (const p of players) assert.deepEqual(p.snapshot().results, result.results)
      party.tick(result.endsAt)
      assert.equal(host.snapshot().phase, 'finished')
    }
  })
}

test('reconnect to a real race releases gas and preserves seat and sequence', () => {
  const { party, host, guest, start } = setup(2, games.filter(g => g.id === 'heat'))
  start()
  const action = { type: 'control', x: 0, y: 0, held: true, seq: 1, roundId: host.snapshot().roundId! } as const
  host.act(action, begin)
  party.tick(begin + 100)
  function heat(player: Player) {
    const snap = player.snapshot()
    assert.ok(snap.phase === 'playing' && snap.arena)
    return (snap.arena.scene.oneButton as { players: { progress: number }[] }).players[0]!.progress
  }
  const held = heat(guest)
  assert.ok(held > 0)
  host.disconnect(begin + 101)
  party.tick(begin + 200)
  assert.ok(heat(guest) < held)
  const back = new Player(party, host.id, begin + 10_000)
  assert.equal(back.snapshot().lastSeq, 1)
  back.act({ ...action, seq: 2 }, begin + 10_000)
  party.tick(begin + 10_100)
  assert.ok(heat(guest) > 0)
})

test('production catalog runs a seven-round tournament with no repeats', () => {
  assert.equal(ROUNDS, 7)
  assert.equal(classicGames.length, 12)
  const { party, host, start } = setup(4, games, false)
  start()
  let now = epoch
  const ids = new Set<string>()
  for (let i = 0; i < ROUNDS; i++) {
    now += INTRO_MS
    party.tick(now)
    const snapshot = host.snapshot()
    assert.ok(snapshot.phase === 'playing')
    ids.add(snapshot.game)
    while (host.snapshot().phase === 'playing' && now < snapshot.endsAt) party.tick(now += 500)
    const results = host.snapshot()
    assert.ok(results.phase === 'results')
    now = results.endsAt
    party.tick(now)
  }
  assert.equal(ids.size, ROUNDS)
  assert.equal(host.snapshot().phase, 'finished')
  host.act({ type: 'rematch' }, now)
  assert.equal(host.snapshot().phase, 'lobby')
})
