import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ClassicGameId } from '../shared/game.ts'
import { classicGames as games } from './index.ts'
import { oneButtonCatalog, startOneButton } from './one-button.ts'

type Scene = {
  cue: string; tone: string; feature?: string; detail?: string; progress?: number
  players: { score: number; status?: string; progress?: number }[]
  target?: [number, number]
}
const seed = 746
function run(id: ClassicGameId, n = 2) {
  const match = startOneButton(id, seed, n)
  const seq = Array.from({ length: n }, () => 0)
  const scene = () => match.view().scene.oneButton as Scene
  const send = (held: boolean, t: number, seat = 0) => {
    seq[seat] = seq[seat]! + 1
    assert.ok(match.input(seat, seq[seat]!, { x: 0, y: 0, held }, t))
  }
  const tap = (t: number, seat = 0) => {
    send(true, t, seat)
    send(false, t + 5, seat)
    match.advance(t + 20)
  }
  function waitUntil(check: (s: Scene) => boolean, start = match.ms, end = 5_000) {
    for (let t = start; t <= end; t += 20) {
      match.advance(t)
      if (check(scene())) return t
    }
    assert.fail('Expected cue was not reached: ' + id)
  }
  return { match, send, tap, scene, waitUntil }
}
const score = (r: ReturnType<typeof run>, i = 0) => r.match.view().scores[i]!

test('catalog is twelve distinct, short, joystick-free rounds with serializable public frames', () => {
  const labels = new Set(games.map(game => game.title))
  assert.equal(labels.size, 12)
  for (const game of games) for (const n of [2, 3, 4]) {
    assert.equal(game.directions, false)
    assert.ok(game.duration >= 10000 && game.duration <= 18000)
    const m = game.create(seed, n), initial = m.view()
    assert.equal(initial.scores.length, n)
    const first = initial.scene.oneButton as Scene
    assert.equal(first.players.length, n)
    assert.ok(first.cue && first.tone)
    m.advance(game.duration - 1)
    assert.equal(m.done, false)
    m.advance(game.duration)
    assert.equal(m.done, true)
    assert.ok(m.view().scores.every(Number.isSafeInteger))
    assert.ok(!JSON.stringify(m.view()).includes('"seed"'))
    const saved = m.view()
    assert.equal(m.input(0, 999, { x: 0, y: 0, held: true }, game.duration), false)
    assert.deepEqual(m.view(), saved)
  }
})
test('ice: holding only through cracks earns points; holding on calm ice costs a point', () => {
  const r = run('ice')
  const t = r.waitUntil(s => s.tone === 'go')
  r.send(true, t, 0)
  r.match.advance(t + 400)
  const before = score(r)
  assert.ok(before > score(r, 1))
  const calm = r.waitUntil(s => s.tone === 'wait', t + 400)
  const atCalm = score(r)
  r.match.advance(calm + 200)
  assert.ok(score(r) < atCalm)
  assert.ok(r.scene().players[0]?.status?.includes('спокойном'))
})
test('gold: five coins plus a short pause bank a bag; sixth press spills it', () => {
  const r = run('gold')
  for (const at of [100, 220, 340, 460, 580]) r.tap(at)
  assert.equal(r.scene().players[0]?.progress, 1)
  assert.equal(score(r), 0)
  r.match.advance(1320)
  assert.equal(score(r), 5)
  for (const at of [1400, 1520, 1640, 1760, 1880, 2000]) r.tap(at)
  assert.equal(r.scene().players[0]?.progress, 0.4)
  r.match.advance(2800)
  assert.equal(score(r), 5)
})
test('heat: hold generates speed points; cooling and overheat actually affect scoring', () => {
  const r = run('heat')
  r.send(true, 0)
  r.match.advance(800)
  const meter = r.scene().players[0]!.progress!
  assert.ok(meter > 0.4)
  assert.ok(score(r) > 0)
  r.send(false, 800)
  r.match.advance(1000)
  assert.ok(r.scene().players[0]!.progress! < meter)
  r.send(true, 1000)
  r.match.advance(2800)
  assert.equal(r.scene().players[0]!.status, 'Охлаждение')
  const hot = score(r)
  r.match.advance(3100)
  assert.equal(score(r), hot)
})
test('bomb: only the current owner can pass; the new owner loses the explosion point', () => {
  const r = run('bomb', 4)
  const owner = r.scene().players.findIndex(s => s.status === 'У тебя бомба!')
  assert.ok(owner >= 0)
  const next = (owner + 1) % 4
  r.tap(100, next)
  assert.equal(r.scene().players[owner]?.status, 'У тебя бомба!')
  r.tap(220, owner)
  assert.equal(r.scene().players[next]?.status, 'У тебя бомба!')
  r.match.advance(3800)
  assert.equal(score(r, next), -1)
  assert.equal(score(r, owner), 0)
})
test('paint: three consecutive correct beats award a streak bonus, not tap spam', () => {
  const r = run('paint')
  for (const start of [0, 1160, 2320]) r.tap(start + 450)
  assert.equal(score(r), 4)
  r.tap(2880)
  assert.equal(score(r), 4)
})
test('space: dock only when the meter is in the band, one chance per pass', () => {
  const r = run('space')
  r.tap(100)
  assert.equal(score(r), 0)
  const t = r.waitUntil(s => s.tone === 'go', 2300)
  r.tap(t)
  r.tap(t + 80)
  assert.equal(score(r), 2)
})
test('reaction: inclusive green window rewards all correct seats, false start locks that signal', () => {
  const r = run('reaction', 3)
  r.tap(200, 1)
  const t = r.waitUntil(s => s.tone === 'go')
  r.tap(t, 0)
  r.tap(t + 160, 1)
  r.tap(t + 320, 2)
  assert.deepEqual(r.match.view().scores, [1, -1, 1])
})
test('tower: charge/release awards a placed block, a disconnect during charge does not', () => {
  const r = run('tower')
  r.send(true, 0)
  r.match.advance(900)
  assert.ok(r.scene().players[0]!.progress! > 0.5)
  r.send(false, 900)
  r.match.advance(920)
  assert.equal(score(r), 1)
  r.send(true, 1200)
  r.match.advance(2050)
  r.match.release(0, 2050)
  r.match.advance(2120)
  assert.equal(r.scene().players[0]!.progress, 0)
  assert.equal(score(r), 1)
})
test('lava: a jump inside the visible barrier window succeeds; an early one does not', () => {
  const r = run('lava')
  r.tap(80)
  const t = r.waitUntil(s => s.tone === 'go', 2150)
  r.tap(t + 140)
  assert.equal(score(r), 1)
})
test('fish: cast, wait and strike on the individual bite; striking early does not award', () => {
  const r = run('fish')
  r.tap(100, 0)
  r.tap(180, 1)
  r.tap(300, 1)
  const t = r.waitUntil(s => s.players[0]?.progress === 1)
  r.tap(t + 120)
  assert.deepEqual(r.match.view().scores, [1, 0])
})
test('football: a goal outside the keeper window scores for both teammates with four players', () => {
  const r = run('football', 4)
  assert.equal(r.match.view().scene.teams, true)
  r.tap(0)
  r.tap(100)
  assert.deepEqual(r.match.view().scores, [1, 0, 1, 0])
  r.tap(2450 + 1000, 1)
  assert.deepEqual(r.match.view().scores, [1, 0, 1, 0])
})
test('maze: choose matching symbol and avoid decoy, including simultaneous seats', () => {
  const r = run('maze')
  const wanted = r.scene().detail!.slice(-1)
  const t = r.waitUntil(s => !s.cue.endsWith(wanted), 0, 9000)
  r.tap(t)
  assert.equal(score(r), -1)
  const good = r.waitUntil(s => s.cue.endsWith(wanted), t + 20, 9000)
  r.tap(good, 0)
  r.tap(good + 200, 1)
  assert.deepEqual(r.match.view().scores, [0, 1])
  assert.equal(r.match.input(0, 1, { x: 0, y: 0, held: true }, good + 300), false)
})
test('one-button frames ignore analog movement and replay deterministically', () => {
  const a = startOneButton('reaction', seed, 2)
  const b = startOneButton('reaction', seed, 2)
  for (const [j, t] of [900, 930, 2900, 2930].entries()) {
    const held = j % 2 === 0
    assert.ok(a.input(0, j, { x: 0, y: 0, held }, t))
    assert.ok(b.input(0, j, { x: 0.7, y: -1, held }, t))
  }
  a.advance(oneButtonCatalog.reaction.seconds * 1000)
  b.advance(oneButtonCatalog.reaction.seconds * 1000)
  assert.deepEqual(a.view(), b.view())
})
