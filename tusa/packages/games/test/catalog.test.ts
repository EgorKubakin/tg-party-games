import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ids, catalog, start, places, points, schedule } from '../src/index.ts'
import { idle } from '../src/model.ts'

test('Состав турнира, ничьи и проверка состава игроков', () => {
  assert.equal(new Set(ids).size, 12)
  assert.deepEqual(Object.keys(catalog), [...ids])
  assert.deepEqual(places([8, 8, 5, 2]), [1, 1, 3, 4])
  assert.deepEqual(points([8, 8, 5, 2]), [3, 3, 1, 0])
  for (let seed = 0; seed < 100; seed++) {
    const run = schedule(seed)
    assert.equal(new Set(run).size, 5)
    assert.equal(run.length, 5)
    assert.deepEqual(schedule(seed), run)
  }
  assert.throws(() => start('heat', { n: 5, seed: 1 }))
  assert.throws(() => start('ice', { n: 4, seed: 1, mode: 'teams' }))
  assert.throws(() => start('football', { n: 3, seed: 1, mode: 'teams' }))
  assert.throws(() => start('reaction', { n: 2, seed: 1, bots: [2] }))
})

test('Удержание, повторы, короткий тап, потеря соединения и неверный ввод', () => {
  const game = start('heat', { seed: 45, n: 3, bots: [2] })
  const gas = { ...idle(), held: true }
  assert.equal(game.input(0, 0, gas, 0), true)
  assert.equal(game.input(0, 0, idle(), 100), false)
  assert.equal(game.input(2, 1, gas, 0), false)
  assert.equal(game.input(-1, 1, gas, 0), false)
  assert.equal(game.input(1, 1, { ...gas, x: NaN }, 0), false)
  assert.equal(game.input(1, 1, { ...gas, y: 2 }, 0), false)
  assert.equal(game.input(1, 1, gas, -1), false)
  game.advance(1040)
  assert.equal(game.view().scene.cars[0].gas, true)
  assert.equal(game.input(0, 1, idle(), 720), false)
  game.release(0, 1050)
  game.advance(1060)
  assert.equal(game.view().scene.cars[0].gas, false)
  const tap = start('reaction', { seed: 0, n: 2 })
  tap.input(0, 1, gas, 1)
  tap.input(0, 2, idle(), 2)
  tap.advance(20)
  assert.deepEqual(tap.view().scores, [-1, 0])
})

test('Короткий прыжок запоминает направление нажатия до следующего тика', () => {
  const game = start('lava', { seed: 1, n: 2 })
  const before = game.view().scene.actors[0]
  assert.ok(game.input(0, 1, { x: 1, y: 1, held: true }, 1))
  assert.ok(game.input(0, 2, { x: -1, y: 0, held: false }, 2))
  game.advance(520)
  const after = game.view().scene.actors[0]
  assert.equal(after.x, before.x + 106)
  assert.equal(after.y, before.y + 106)

  const disconnected = start('lava', { seed: 1, n: 2 })
  assert.ok(disconnected.input(0, 1, { x: 1, y: 0, held: true }, 1))
  disconnected.release(0, 2)
  disconnected.advance(520)
  assert.deepEqual(disconnected.view().scene.actors[0], before)
})

for (const id of ids) {
  test(id + ' · 100 seed, четыре независимых экземпляра и восстановление после паузы', () => {
    for (let seed = 0; seed < 100; seed++) {
      const n = 2 + (seed % 3)
      const o = {
        n,
        seed,
        bots: [1],
        mode: id === 'football' && n === 4 && seed % 2 === 0 ? ('teams' as const) : ('solo' as const),
      }
      const a = start(id, o),
        b = start(id, o),
        c = start(id, o),
        pristine = start(id, o)
      const before = pristine.view()
      for (const game of [a, b]) {
        assert.equal(game.input(0, 1, { x: 0.6, y: 0.8, held: true }, 0), true)
        if (game === a)
          for (let t = 0; t < 500; t += 63) {
            game.advance(t)
            game.view()
          }
        assert.equal(game.input(0, 2, idle(), 500), true)
        game.advance(2000)
      }
      const frame = a.view()
      assert.deepEqual(frame, b.view())
      assert.deepEqual(c.view(), before)
      c.advance(500)
      assert.deepEqual(pristine.view(), before)
      assert.equal(frame.scores.length, n)
      assert.ok(frame.scores.every(Number.isSafeInteger))
      JSON.stringify(frame, (_, v) => {
        if (typeof v === 'number') assert.ok(Number.isFinite(v))
        return v
      })
      const key = Object.keys(frame.scene)[0]
      Reflect.deleteProperty(frame.scene, key)
      frame.scores[0] = 10_000
      assert.deepEqual(a.view(), b.view())
      assert.ok(!('seed' in frame))
    }
  })
  test(id + ' · полная партия ботов на 2, 3 и 4 места, после финала всё заморожено', () => {
    for (const n of [2, 3, 4]) {
      const game = start(id, { n, seed: n * 17, bots: [0, 1, 2, 3].slice(0, n) })
      game.advance(180000)
      const frame = game.view()
      assert.ok(frame.done, id + ' / ' + n)
      assert.ok(frame.scores.every(Number.isSafeInteger))
      assert.ok(frame.ms > 0)
      if (catalog[id][3] && id !== 'tower') assert.equal(frame.ms, catalog[id][3] * 1000)
      game.advance(200000)
      assert.deepEqual(game.view(), frame)
    }
  })
}
for (const id of ['gold', 'paint', 'space', 'tower', 'fish', 'football'] as const) {
  test(id + ' · последняя миллисекунда раунда', () => {
    const game = start(id, { seed: 71, n: 2 })
    const end = catalog[id][3] * 1000
    assert.ok(game.input(0, 1, { x: 1, y: 0, held: true }, end - 1))
    assert.equal(game.done, false)
    assert.equal(game.input(0, 2, idle(), end), false)
    assert.equal(game.done, true)
    assert.equal(game.ms, end)
    const snapshot = game.view()
    assert.equal(game.input(0, 3, idle(), end + 1), false)
    game.advance(end * 2)
    assert.deepEqual(snapshot, game.view())
  })
}
