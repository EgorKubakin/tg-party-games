import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MatchRoom } from '../../apps/server/room.ts'
import { games } from '../../packages/games/index.ts'
import { INTRO_MS, MAX_PLAYERS, RESULTS_MS, room as roomSchema, type Room } from '../../packages/shared/index.ts'

const zero = 1_800_000_000_000
const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => ({ id: String(i + 1), name: 'Игрок ' + i, startCode: null }))
function make(n: number, mode?: 'arcade') {
  const r = new MatchRoom('ABC234', seats[0]!, mode)
  for (const p of seats.slice(1, n)) assert.equal(r.join(p), undefined)
  for (const p of seats.slice(0, n)) assert.equal(r.handle(p.id, { type: 'ready', value: true }, zero, games), undefined)
  return r
}
function snapshot(r: MatchRoom, now: number): Room {
  return roomSchema.parse(r.snapshot('1', now))
}
for (const n of [2,3,4]) {
  test('real arcade rooms start, serialize, score and finish for ' + n + ' players', () => {
    const r = make(n, 'arcade')
    assert.equal(r.handle('1', { type:'start' }, zero, games), undefined)
    let now = zero
    const order = n === 3 ? ['harbor-duel','catapult-duel'] : ['harbor-duel','catapult-duel','puck-duel']
    for (const id of order) {
      const matchIntro = snapshot(r, now)
      assert.equal(matchIntro.phase, 'intro')
      assert.equal(matchIntro.matchRounds, order.length)
      now += INTRO_MS
      r.advance(now)
      const playing = snapshot(r, now)
      assert.equal(playing.phase, 'playing')
      assert.equal(playing.game, id)
      if (playing.phase !== 'playing') throw Error('not playing')
      assert.equal(playing.arena?.seats.length, n)
      assert.equal(playing.arena?.scene.kind, id)
      for (let i = 0; i < n; i++) assert.equal(r.handle(seats[i]!.id,
        { type: 'control', roundId: playing.roundId, x:0, y:0, held:true, seq:1 }, now + i, games), undefined)
      now = playing.endsAt
      r.advance(now)
      const result = snapshot(r, now)
      assert.equal(result.phase, 'results')
      assert.equal(result.results.length, n)
      now += RESULTS_MS
      r.advance(now)
    }
    assert.equal(snapshot(r, now).phase, 'finished')
    assert.equal(r.handle('1', { type: 'rematch' }, now, games), undefined)
    const back = snapshot(r, now)
    assert.equal(back.phase, 'lobby')
    assert.equal(back.mode, 'arcade')
    assert.ok(back.players.every(p => !p.ready && p.total === 0))
  })
}
test('legacy rooms never randomly mix the arcade rounds', () => {
  const r = make(2)
  assert.equal(r.handle('1',{type:'start'},zero,games), undefined)
  const first = snapshot(r, zero)
  assert.equal(first.mode, undefined)
  assert.equal(first.matchRounds, undefined)
  assert.ok(!first.game?.endsWith('-duel'))
})

