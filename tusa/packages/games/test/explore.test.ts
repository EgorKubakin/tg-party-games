import test from 'node:test'
import assert from 'node:assert/strict'
import { gold, maze, paint, space } from '../src/explore.ts'
import type { Maze } from '../src/maze.ts'
import { randomFrom, start } from '../src/index.ts'
import { dist, idle } from '../src/model.ts'
import type { Config, Control } from '../src/model.ts'

const config = (n = 2, seed = 41): Config => ({ n, random: randomFrom(seed), mode: 'solo' })
const still: Control = { ...idle(), tap: false }
const right = { ...still, x: 1 }
const dash = { ...right, held: true, tap: true }

// These mechanics tests arrange exact positions via the internal simulation.
// External consumers only receive structured clones from start().view().
test('gold: a contested coin has no owner; only a personal deposit scores', () => {
  const round = gold(config())
  const {
    actors: [a, b],
    coins,
    bases,
  } = round.view()
  coins.length = 0
  coins.push({ x: 480, y: 300 })
  Object.assign(a, { x: 460, y: 300 })
  Object.assign(b, { x: 500, y: 300 })
  round.tick(20, [still, still])
  assert.equal(coins.length, 1)
  assert.deepEqual([a.cargo, b.cargo], [0, 0])
  b.x += 3
  round.tick(40, [still, still])
  assert.equal(coins.length, 0)
  assert.deepEqual([a.cargo, b.cargo], [1, 0])
  Object.assign(a, bases[1])
  round.tick(60, [still, still])
  assert.deepEqual(round.scores(), [0, 0])
  assert.equal(a.cargo, 1)
  Object.assign(a, bases[0])
  round.tick(80, [still, still])
  assert.deepEqual(round.scores(), [1, 0])
  assert.equal(a.cargo, 0)
})

test('gold: pile-up scatters half of each inventory once, not the bank', () => {
  const round = gold(config(3))
  const { actors, coins } = round.view()
  actors.forEach((a, i) => Object.assign(a, { x: 455 + i * 25, y: 300, cargo: i + 2, score: 8 }))
  coins.length = 0
  round.tick(20, [still, still, still])
  assert.equal(coins.length, 5)
  assert.deepEqual(
    actors.map((a) => a.cargo),
    [1, 1, 2],
  )
  assert.deepEqual(round.scores(), [8, 8, 8])
  for (let t = 40; t < 300; t += 20) round.tick(t, [dash, dash, dash])
  assert.equal(actors[1].stun, 20)
  assert.equal(actors[1].boost, 0)
  assert.equal(coins.length, 5)
  round.tick(300, [still, still, still])
  assert.equal(actors[1].stun, 0)
  round.tick(320, [still, still, still])
  assert.equal(coins.length, 5)
  for (let t = 340; t <= 520; t += 20) round.tick(t, [still, still, still])
  assert.equal(coins.length, 6)
})

test('paint: contested cells retain their owner, a takeover transfers one point', () => {
  const round = paint(config())
  const {
    actors: [a, b],
    cells,
    cols,
  } = round.view()
  round.tick(20, [still, still])
  assert.deepEqual(round.scores(), [1, 1])
  b.x = a.x
  round.tick(40, [still, still])
  assert.equal(cells[7 * cols + 2], 0)
  assert.deepEqual(round.scores(), [1, 1])
  a.x += 40
  round.tick(60, [still, still])
  assert.equal(cells[7 * cols + 2], 1)
  assert.deepEqual(round.scores(), [1, 2])
  round.tick(80, [still, still])
  assert.deepEqual(round.scores(), [1, 2])
})

test('paint: scores always equal area, including with four moving players', () => {
  const round = start('paint', { n: 4, seed: 18, bots: [0, 1, 2, 3] })
  for (let t = 0; t <= 45_000; t += 300) {
    round.advance(t)
    const { scores, scene } = round.view()
    assert.deepEqual(
      scores,
      scores.map((_, i) => scene.cells.filter((owner) => owner === i).length),
    )
  }
})

test('dash: 220 ms boost and 2400 ms cooldown, hold alone cannot retrigger it', () => {
  const round = paint(config())
  const a = round.view().actors[0]
  round.tick(20, [dash, still])
  assert.equal(a.cd, 2400)
  const speed = a.vx
  for (let t = 40; t <= 220; t += 20) round.tick(t, [right, still])
  assert.equal(a.boost, 20)
  assert.equal(a.vx, speed)
  round.tick(240, [dash, still])
  assert.equal(a.boost, 0)
  assert.ok(a.vx < speed)
  for (let t = 260; t <= 2400; t += 20) round.tick(t, [right, still])
  assert.equal(a.cd, 20)
  round.tick(2420, [{ ...right, held: true }, still])
  assert.equal(a.cd, 0)
  assert.equal(a.boost, 0)
  round.tick(2440, [right, still])
  round.tick(2460, [dash, still])
  assert.equal(a.boost, 220)
})

test('space: cargo slows flight, delivery unloads and credits the ship', () => {
  const round = space(config())
  const {
    actors: [a, b],
    crystals,
    stations,
  } = round.view()
  crystals.length = 0
  crystals.push({ x: 65, y: 115 })
  Object.assign(a, { x: 65, y: 115 })
  Object.assign(b, { x: 65, y: 170 })
  round.tick(20, [still, still])
  assert.equal(a.cargo, 1)
  assert.equal(crystals.length, 0)
  assert.deepEqual(round.scores(), [0, 0])
  round.tick(40, [right, right])
  assert.ok(a.vx < b.vx && a.vx > 0)
  Object.assign(a, stations[0])
  round.tick(60, [still, still])
  assert.equal(a.cargo, 0)
  assert.deepEqual(round.scores(), [1, 0])
})

test('space: a debris hit costs one crystal; the central asteroid blocks movement', () => {
  const round = space(config())
  const {
    actors: [a, b],
    crystals,
    debris,
    asteroid,
  } = round.view()
  crystals.length = 0
  Object.assign(a, { x: debris[0].x, y: debris[0].y, cargo: 3 })
  Object.assign(b, { x: asteroid.x - asteroid.r - 18, y: asteroid.y })
  round.tick(20, [still, right])
  assert.notDeepEqual(round.view().debris[0], debris[0])
  assert.equal(a.cargo, 2)
  assert.equal(a.stun, 440)
  assert.equal(dist(b, asteroid), asteroid.r + 18)
  for (let t = 40; t < 460; t += 20) round.tick(t, [still, right])
  assert.equal(a.stun, 20)
  round.tick(460, [still, right])
  assert.equal(a.stun, 0)
  assert.equal(a.cargo, 2)
})

for (const [id, limit] of [
  ['gold', 60_000],
  ['space', 60_000],
  ['paint', 45_000],
] as const) {
  test(id + ': the last input is accepted strictly before the time limit', () => {
    const round = start(id, { n: 2, seed: 11 })
    assert.equal(round.input(0, 0, right, limit - 1), true)
    assert.equal(round.done, false)
    assert.equal(round.input(0, 1, right, limit), false)
    assert.equal(round.done, true)
    const final = round.view()
    round.advance(limit + 20)
    assert.deepEqual(round.view(), final)
    assert.equal(final.ms, limit)
  })
}

// Independent reachability check using only the walls the renderer receives.
function distances({ walls, cols, rows, left, top, size }: Maze) {
  const blocked = new Set<number>()
  for (const w of walls) {
    if (w.open) continue
    const x = (w.x1 - left) / size,
      y = (w.y1 - top) / size
    const vertical = w.x1 === w.x2
    if (vertical ? x === 0 || x === cols : y === 0 || y === rows) continue
    const b = y * cols + x
    const a = b - (vertical ? 1 : cols)
    blocked.add(a * cols * rows + b)
  }
  const start = (cols * rows - 1) / 2
  const queue = [start]
  const depth = Array<number>(cols * rows).fill(Infinity)
  depth[start] = 0
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    for (const j of [i - 1, i + 1, i + cols, i - cols]) {
      if (j < 0 || j >= depth.length || Math.abs((j % cols) - (i % cols)) > 1 || depth[j] !== Infinity)
        continue
      if (blocked.has(Math.min(i, j) * cols * rows + Math.max(i, j))) continue
      depth[j] = depth[i] + 1
      queue.push(j)
    }
  }
  return depth
}

test('maze: both layouts keep all rooms connected and all four starts equidistant on 100 seeds', () => {
  for (let seed = 0; seed < 100; seed++) {
    const round = start('maze', { n: 4, seed })
    for (const ms of [0, 3200]) {
      round.advance(ms)
      const { scene } = round.view()
      const depth = distances(scene)
      assert.ok(depth.every(Number.isFinite))
      const corners = scene.actors.map(
        (a) =>
          depth[
            Math.floor((a.y - scene.top) / scene.size) * scene.cols +
              Math.floor((a.x - scene.left) / scene.size)
          ],
      )
      assert.ok(corners.every((d) => d === corners[0] && d > 0))
    }
  }
})

test('maze: doors change exactly on schedule and restore their initial positions', () => {
  const round = start('maze', { n: 2, seed: 3 })
  const doors = () =>
    round
      .view()
      .scene.walls.filter((w) => w.door)
      .map((w) => w.open)
  round.advance(3199)
  const before = doors()
  assert.ok(before.includes(true) && before.includes(false))
  assert.equal(round.view().scene.swapIn, 20)
  round.advance(3200)
  assert.deepEqual(
    doors(),
    before.map((v) => !v),
  )
  assert.equal(round.view().scene.swapIn, 3200)
  round.advance(3220)
  assert.deepEqual(
    doors(),
    before.map((v) => !v),
  )
  round.advance(6400)
  assert.deepEqual(doors(), before)
})

test('maze: outer wall blocks a dash, mirrored arrivals share first place', () => {
  const round = maze(config())
  const [a, b] = round.view().actors
  const origin = { x: a.x, y: a.y }
  round.tick(20, [
    { ...dash, x: -1 },
    { ...dash, x: 1 },
  ])
  assert.equal(dist(a, origin), 0)
  let done = false
  for (let t = 40; t <= 60_000 && !done; t += 20) {
    const move = round.bot(0, t)
    done = round.tick(t, [
      { ...move, tap: false },
      { x: -move.x, y: -move.y, held: false, tap: false },
    ])
  }
  assert.equal(done, true)
  assert.equal(dist(a, round.view().goal), 0)
  assert.equal(dist(b, round.view().goal), 0)
  assert.deepEqual(round.scores(), [1, 1])
})

test('maze: bots escape alternating shortcut loops without a round timeout', () => {
  for (const [seed, n] of [
    [360, 3],
    [846, 4],
  ]) {
    const bots = Array.from({ length: n }, (_, i) => i)
    const round = start('maze', { n, seed, bots })
    round.advance(60_000)
    const { done, scene, scores } = round.view()
    assert.equal(done, true)
    assert.ok(scores.includes(1))
    scene.actors.forEach((a, i) => assert.equal(scores[i], Number(dist(a, scene.goal) === 0)))
  }
})
