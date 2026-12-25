import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startArcade, type ArcadeScene } from './arcade.ts'
type Kind = ArcadeScene['kind']
type Data = { [K in Kind]: Extract<ArcadeScene, { kind: K }>['data'] }
function state<K extends Kind>(game: ReturnType<typeof startArcade>, kind: K): Data[K] {
  const view = game.view().scene as unknown as ArcadeScene
  assert.equal(view.kind, kind)
  return view.data as Data[K]
}
const pad = (held: boolean, cancel = false) => ({ x: 0, y: cancel ? -1 : 0, held })

test('online harbor uses equal hazards and real independent steering for four seats', () => {
  const g = startArcade('harbor-duel', 22, 4)
  g.advance(1100)
  const bs = state(g, 'harbor-duel').barriers
  assert.equal(bs.length, 4)
  const target = bs[0]!
  assert.ok(bs.every(b => b.lane === target.lane && b.at === target.at))
  for (const p of [0, 1, 2, 3]) if ((p === 0 && target.lane === 0) || (p > 0 && target.lane === 1)) {
    assert.equal(g.input(p, 1, pad(true), 1101), true)
    assert.equal(g.input(p, 2, pad(false), 1102), true)
  }
  g.advance(Math.ceil(target.at * 1000) + 10)
  assert.deepEqual(g.view().scores, [1, 0, 0, 0])
  assert.equal(g.input(0, 1, pad(true), 3220), false)
  assert.equal(g.input(4, 1, pad(true), 3220), false)
})
test('server-authoritative catapult scores after flight and cancels held input without a shot', () => {
  const g = startArcade('catapult-duel', 22, 4)
  const target = state(g, 'catapult-duel').archers[0]!.goal
  const release = 500 + Math.round(1400 * target)
  for (let i=0; i<4; i++) assert.ok(g.input(i, 1, pad(true), 500))
  assert.ok(g.input(0, 2, pad(false), release))
  assert.ok(g.input(1, 2, pad(false,true), release))
  g.release(2, release)
  assert.ok(g.input(3, 2, pad(false), release + 5))
  assert.deepEqual(g.view().scores, [0, 0, 0, 0])
  g.advance(release + 600)
  assert.deepEqual(g.view().scores, [1, 0, 0, 1])
})
test('online puck direct return sends the same puck to the opposing side and teams get points', () => {
  const g = startArcade('puck-duel', 22, 4)
  g.advance(1450)
  const before = state(g, 'puck-duel')
  const defender = before.defender
  assert.ok(defender >= 0 && defender < 4)
  assert.notEqual(before.vy, 0)
  assert.ok(g.input(defender, 1, pad(true), 1480))
  assert.ok(g.input(defender, 2, pad(false), 1490))
  g.advance(1750)
  const after = state(g, 'puck-duel')
  assert.equal(Math.sign(after.vy), -Math.sign(before.vy))
  assert.notEqual(after.defender % 2, defender % 2)
  g.advance(3920)
  const scores = g.view().scores
  assert.equal(scores[0], scores[2]); assert.equal(scores[1], scores[3])
  assert.ok(scores[defender % 2]! > scores[1 - defender % 2]!)
})
test('online puck an adjacent teammate cannot steal the assigned defense', () => {
  const g = startArcade('puck-duel', 22, 4)
  g.advance(1450)
  const before = state(g, 'puck-duel')
  const defender = before.defender
  assert.ok(g.input((defender + 2) % 4, 1, pad(true), 1480))
  g.advance(2250)
  const scores = g.view().scores
  assert.ok(scores[1 - defender % 2]! > scores[defender % 2]!)
})
test('arcade rounds expire on time and reject forged axes, invalid seats, and late presses', () => {
  for (const id of ['harbor-duel', 'catapult-duel', 'puck-duel'] as const) {
    const g = startArcade(id, 22, 2)
    assert.equal(g.input(0, 1, { x: 1, y: 1, held: true }, 0), false)
    assert.equal(g.input(-1, 1, pad(true), 0), false)
    g.advance(90_000)
    assert.equal(g.done, true)
    assert.equal(g.input(0, 1, pad(true), 90001), false)
  }
})

