import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bomb, football, ice, lava } from '../src/arena.ts'
import { dist, idle } from '../src/model.ts'
import type { Config, Control, Game } from '../src/model.ts'

const config: Config = { n: 2, mode: 'solo', random: () => 0 }
const rest = { ...idle(), tap: false }
const right = { ...rest, x: 1 }
const up = { ...rest, y: -1 }
const tap = (c: Control) => ({ ...c, tap: true, held: true })

// Drive the public interface exclusively. Tests never change actor coordinates.
function driver(game: Game) {
  let ms = 0,
    finished = false
  const n = game.scores().length
  return (until: number, ...actions: Control[]) => {
    while (ms < until && !finished) {
      ms += 20
      finished = game.tick(
        ms,
        Array.from({ length: n }, (_, i) => actions[i] ?? rest),
      )
    }
    return { ms, finished }
  }
}

test('ice — инерция сохраняется, повторный рывок на перезарядке не ускоряет', () => {
  const g = ice(config),
    step = driver(g)
  const { rx, ry } = g.view()
  step(20, tap(right))
  const { x, vx } = g.view().actors[0]
  step(40, tap(rest))
  assert.ok(g.view().actors[0].x > x)
  assert.ok(g.view().actors[0].vx > 0 && g.view().actors[0].vx < vx)
  assert.ok(g.view().rx < rx && g.view().ry < ry)
  step(1600)
  assert.equal(g.view().cooldown[0], 20)
  step(1620)
  assert.equal(g.view().cooldown[0], 0)
})

test('ice — столкновение передаёт импульс и выталкивает соперника с льдины', () => {
  const g = ice(config),
    step = driver(g)
  step(600, right)
  step(620, tap(right))
  step(1200, right)
  assert.ok(g.view().actors[1].vx > 0)
  assert.ok(step(2500, right).finished)
  assert.deepEqual(g.scores(), [1, 0])
  assert.equal(g.view().actors[1].alive, false)
})

test('ice — симметричное одновременное падение оставляет ничью', () => {
  const g = ice(config),
    step = driver(g)
  assert.equal(step(48000).finished, true)
  assert.deepEqual(g.scores(), [0, 0])
  assert.ok(g.view().actors.every((a) => !a.alive))
})

test('bomb — до касания бомба у первого игрока, после действует защита 600 мс', () => {
  const g = bomb(config),
    step = driver(g)
  assert.deepEqual(Object.keys(g.view()).sort(), ['actors', 'cooldown', 'holder', 'lock'])
  step(1340, right)
  assert.equal(g.view().holder, 0)
  step(1360, right)
  assert.equal(g.view().holder, 1)
  assert.equal(g.view().lock, 600)
  step(1940, right, { ...rest, x: -1 })
  assert.equal(g.view().lock, 20)
  assert.equal(g.view().holder, 1)
  step(1960)
  assert.equal(g.view().lock, 0)
})

test('bomb — касание ровно на взрыве опаздывает, за один такт до взрыва успевает', () => {
  for (const delay of [5440, 5420]) {
    const g = bomb(config),
      step = driver(g)
    step(delay)
    assert.equal(step(6780, right).finished, false)
    assert.equal(g.view().holder, delay === 5440 ? 0 : 1)
    assert.equal(step(6800, right).finished, true)
    assert.equal(g.view().holder, -1)
    assert.deepEqual(g.scores(), delay === 5440 ? [0, 1] : [1, 0])
  }
})

test('bomb — после взрыва выбывший больше не двигается и не получает бомбу', () => {
  const g = bomb({ ...config, n: 4 }),
    step = driver(g)
  assert.equal(step(6800).finished, false)
  const x = g.view().actors[0].x
  assert.equal(g.view().holder, 1)
  step(13600, tap(right))
  assert.equal(g.view().actors[0].x, x)
  assert.equal(g.view().holder, 2)
  assert.equal(step(20400).finished, true)
  assert.deepEqual(g.scores(), [0, 1, 2, 3])
})

test('lava — предупреждение до провала, первая плита падает точно на 3200 мс', () => {
  const g = lava(config),
    step = driver(g)
  step(1340)
  assert.ok(g.view().platforms.every((p) => !p.warning))
  step(1360)
  assert.equal(g.view().platforms.filter((p) => p.warning).length, 1)
  assert.equal(step(3180).finished, false)
  assert.equal(g.view().platforms.length, 35)
  assert.equal(step(3200).finished, true)
  assert.equal(g.view().platforms.length, 34)
  assert.deepEqual(g.scores(), [0, 1])
})

test('lava — диагональный прыжок пересекает зазор, в воздухе второй прыжок не срабатывает', () => {
  const g = lava(config),
    step = driver(g)
  const { x, y } = g.view().actors[0]
  step(2880)
  step(2900, tap({ ...rest, x: Math.SQRT1_2, y: Math.SQRT1_2 }))
  step(3200, tap(up))
  assert.ok(g.view().jump[0] > 45)
  assert.equal(g.view().cooldown[0], 500)
  step(3380)
  assert.ok(g.view().jump[0] > 0)
  assert.equal(step(3400).finished, false)
  assert.equal(g.view().jump[0], 0)
  assert.equal(g.view().actors[0].x, x + 106)
  assert.equal(g.view().actors[0].y, y + 106)
  assert.equal(g.view().actors[0].alive, true)
})

test('lava — без прыжка можно упасть в зазор, за пределы арены прыгать опасно', () => {
  for (const c of [right, tap(up)]) {
    const g = lava(config),
      step = driver(g)
    assert.equal(step(700, c).finished, true)
    assert.deepEqual(g.scores(), [0, 1])
  }
})

test('football — ворота каждого игрока, промах издалека, гол, пауза и повторный ввод мяча', () => {
  const g = football({ ...config, n: 4 }),
    step = driver(g)
  assert.deepEqual(
    g.view().goals.map((goal) => goal.owner),
    [0, 1, 2, 3],
  )
  step(20, tap(right), up)
  assert.equal(g.view().lastTouch, -1)
  assert.equal(g.view().cooldown[0], 440)
  step(600, right, up)
  step(620, tap(right), up)
  assert.equal(g.view().lastTouch, 0)
  step(1340, right, up)
  assert.deepEqual(g.scores(), [0, 0, 0, 0])
  step(1360, right, up)
  assert.deepEqual(g.scores(), [1, -1, 0, 0])
  assert.equal(g.view().restart, 1000)
  step(2340, tap(up))
  assert.equal(g.view().restart, 20)
  assert.deepEqual(g.scores(), [1, -1, 0, 0])
  step(2360)
  assert.equal(g.view().restart, 0)
  assert.equal(g.view().lastTouch, -1)
  assert.deepEqual([g.view().ball.x, g.view().ball.y], [480, 300])
})

test('football — защитник блокирует тот же удар, если не ушёл с линии атаки', () => {
  const g = football(config),
    step = driver(g)
  step(600, right)
  step(620, tap(right))
  step(1000)
  assert.equal(g.view().lastTouch, 1)
  assert.ok(g.view().ball.vx < 0)
  assert.deepEqual(g.scores(), [0, 0])
})

test('football — 2×2, удар без направления, гол приносит очко обоим партнёрам', () => {
  const g = football({ ...config, n: 4, mode: 'teams' }),
    step = driver(g)
  assert.equal(g.view().teams, true)
  assert.equal(g.view().goals.length, 2)
  step(780, { ...rest, x: 0.8944, y: 0.4472 })
  step(800, tap(rest))
  assert.equal(g.view().lastTouch, 0)
  step(1520)
  assert.deepEqual(g.scores(), [1, 0, 1, 0])
  assert.equal(step(59980).finished, false)
  assert.deepEqual(step(60000), { ms: 60000, finished: true })
  assert.deepEqual(g.scores(), [1, 0, 1, 0])
})

test('football — в одиночном режиме у каждого из 2–4 участников свои ворота', () => {
  for (const n of [2, 3, 4]) {
    const g = football({ ...config, n })
    const { goals, actors } = g.view()
    assert.equal(goals.length, n)
    assert.equal(new Set(goals.map((g) => g.side)).size, n)
    assert.ok(actors.every((a, i) => dist(a, goals[i]) < 250))
  }
})
