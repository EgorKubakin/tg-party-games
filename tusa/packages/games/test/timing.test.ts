import assert from 'node:assert/strict'
import test from 'node:test'
import type { Config, Game } from '../src/model.ts'
import { fish, heat, reaction, tower } from '../src/timing.ts'

const config = (n = 2, random = () => 0): Config => ({ n, random, mode: 'solo' })

// Each tick resolves the inputs received between the last frame and this one.
function clock(game: Game) {
  let time = 0
  let down = game.scores().map(() => false)
  let done = false
  function step(...pressed: number[]) {
    assert.equal(done, false)
    const controls = down.map((previous, i) => {
      const held = pressed.includes(i)
      return { x: 0, y: 0, held, tap: held && !previous }
    })
    down = controls.map((c) => c.held)
    time += 20
    done = game.tick(time, controls)
  }
  function advance(ms: number, ...pressed: number[]) {
    while (time < ms) step(...pressed)
    assert.equal(time, ms)
  }
  function until(predicate: () => boolean, ...pressed: number[]) {
    for (let i = 0; i < 5000; i++) {
      if (predicate()) return
      step(...pressed)
    }
    assert.fail('Ожидаемый переход не произошёл за 100 секунд')
  }
  return {
    step,
    advance,
    until,
    get time() {
      return time
    },
    get done() {
      return done
    },
  }
}

test('heat · отпускание газа охлаждает двигатель, перегрев блокирует газ на 1800 мс', () => {
  const game = heat(config()),
    play = clock(game)
  play.advance(4980, 0, 1)
  assert.equal(game.view().cars[0].heat, 99.6)
  assert.equal(game.view().cars[0].lock, 0)
  play.step(0)
  const [hot, cool] = game.view().cars
  assert.equal(hot.heat, 100)
  assert.equal(hot.lock, 1800)
  assert.equal(hot.gas, false)
  assert.equal(cool.heat, 99)
  assert.equal(cool.lock, 0)
  assert.ok(cool.speed < hot.speed)
  play.advance(6780, 0)
  assert.equal(hot.lock, 20)
  assert.ok(hot.speed < cool.speed)
  play.step(0)
  assert.equal(hot.lock, 0)
  assert.equal(hot.gas, false)
  play.step(0)
  assert.equal(hot.gas, true)
  assert.ok(hot.heat < 30)
})

test('heat · охлаждение выигрывает у постоянного газа, одновременный финиш даёт ничью', () => {
  const game = heat(config(4)),
    play = clock(game)
  while (!play.done && play.time < 40000) {
    if (game.view().cars[1].heat < 95) play.step(0, 1, 2)
    else play.step(0)
  }
  assert.ok(play.done)
  const [overheat, first, second, idle] = game.scores()
  assert.equal(first, game.view().finish)
  assert.equal(second, first)
  assert.ok(first > overheat && overheat > idle && idle > 0)
  assert.ok(game.view().cars.every((c) => c.distance <= game.view().finish))
})

test('reaction · фальстарт отнимает очко и закрывает повторную попытку', () => {
  const game = reaction(config()),
    play = clock(game)
  play.advance(580)
  assert.equal(game.view().phase, 'wait')
  assert.equal(game.view().symbol, '')
  play.step(0)
  assert.equal(game.view().phase, 'signal')
  assert.equal(game.view().symbol, '★')
  assert.deepEqual(game.scores(), [-1, 0])
  assert.deepEqual(game.view().locked, [true, false])
  play.step()
  play.step(0)
  assert.deepEqual(game.scores(), [-1, 0])
  play.advance(1480)
  assert.equal(game.view().phase, 'signal')
  play.step(1)
  assert.deepEqual(game.scores(), [-1, 1])
  assert.equal(game.view().phase, 'result')
  play.advance(2000)
  play.step(0, 1)
  assert.equal(game.view().phase, 'wait')
  assert.deepEqual(game.view().locked, [false, false])
  assert.deepEqual(game.view().delta, [0, 0])
  play.step(0, 1)
  assert.deepEqual(game.scores(), [-1, 1])
})

test('reaction · ложный сигнал штрафует только за первое нажатие, пропуск без штрафа', () => {
  const game = reaction(config(2, () => 0.9)),
    play = clock(game)
  for (let round = 1; round <= 3; round++) {
    play.until(() => game.view().phase === 'signal')
    assert.equal(game.view().round, round)
    assert.equal(game.view().target, round === 3)
    if (round !== 3) {
      assert.notEqual(game.view().symbol, '★')
      play.step(1)
      play.step()
      play.step(1)
      assert.deepEqual(game.scores(), [0, -round])
    }
    play.until(() => game.view().phase === 'result')
  }
  assert.deepEqual(game.scores(), [0, -2])
})

test('reaction · выигрывает первый такт с нажатием, возможна ничья на седьмом очке', () => {
  const game = reaction(config(4)),
    play = clock(game)
  for (let score = 1; score <= 7; score++) {
    play.until(() => game.view().phase === 'signal')
    play.step(1, 3)
    assert.equal(play.done, score === 7)
    if (!play.done) play.step(0, 2)
    assert.deepEqual(game.scores(), [0, score, 0, score])
  }
})

test('tower · обрезка выступа, отскок от края и независимость башен', () => {
  const game = tower(config()),
    play = clock(game)
  play.step(0)
  const [first, second] = game.view().lanes
  assert.deepEqual(first.blocks, [
    { x: 44, w: 112 },
    { x: 44, w: 68 },
  ])
  assert.equal(first.moving.w, 68)
  assert.equal(second.moving.w, 112)
  play.advance(920, 0)
  assert.equal(first.score, 1)
  const before = second.moving.x
  play.advance(960, 0)
  assert.ok(second.moving.x < before)
  assert.deepEqual(game.scores(), [1, 0])
})

test('tower · точная установка сохраняет ширину, подсветка гаснет по таймеру', () => {
  const game = tower(config()),
    play = clock(game)
  play.advance(460)
  const lane = game.view().lanes[0]
  assert.ok(Math.abs(lane.moving.x - 44) < 1)
  play.step(0)
  assert.equal(lane.perfect, 340)
  assert.deepEqual(lane.blocks[1], lane.blocks[0])
  assert.equal(lane.moving.w, 112)
  play.advance(800)
  assert.equal(lane.perfect, 20)
  play.step()
  assert.equal(lane.perfect, 0)
})

test('tower · промах не увеличивает высоту, выбывание последнего завершает раунд', () => {
  const game = tower(config()),
    play = clock(game)
  play.step(0)
  play.step()
  play.step(0, 1)
  assert.equal(game.view().lanes[0].alive, false)
  assert.equal(game.view().lanes[1].alive, true)
  assert.equal(play.done, false)
  play.step()
  play.step(0, 1)
  assert.equal(play.done, true)
  assert.deepEqual(game.scores(), [1, 1])
})

test('tower · нажатие в последние 20 мс учитывается', () => {
  const game = tower(config()),
    play = clock(game)
  play.advance(44980)
  assert.equal(play.done, false)
  play.step(1)
  assert.equal(play.done, true)
  assert.deepEqual(game.scores(), [0, 1])
})

test('fish · ранняя и поздняя подсечка, поклёвка и пауза до нового заброса', () => {
  const game = fish(config(4)),
    play = clock(game)
  const phases = () => game.view().rods.map((r) => r.phase)
  play.step(0, 1, 2, 3)
  play.advance(860)
  assert.ok(phases().every((p) => p === 'wait'))
  play.step()
  assert.ok(phases().every((p) => p === 'nibble'))
  play.advance(1180)
  play.step(0)
  assert.deepEqual(phases(), ['result', 'bite', 'bite', 'bite'])
  assert.equal(game.view().rods[0].last, 'Спугнули!')
  play.step(1)
  assert.equal(game.view().rods[1].last, 'Карась')
  assert.deepEqual(game.scores(), [0, 1, 0, 0])
  play.advance(1980)
  play.step(0, 1)
  assert.deepEqual(phases(), ['ready', 'result', 'bite', 'bite'])
  play.step()
  assert.equal(game.view().rods[1].phase, 'ready')
  play.advance(2080)
  play.step(2)
  assert.deepEqual(game.scores(), [0, 1, 1, 0])
  assert.equal(game.view().rods[3].last, 'Ушла!')
  play.step(3)
  assert.deepEqual(game.scores(), [0, 1, 1, 0])
})

test('fish · одинаковые условия для каждого заброса при разном времени старта', () => {
  const game = fish(config()),
    play = clock(game)
  for (const i of [1, 0]) {
    for (const points of [1, 1, 1, 2, 2, 4]) {
      play.until(() => game.view().rods[i].phase === 'ready')
      play.step(i)
      const rod = game.view().rods[i]
      assert.deepEqual(Object.keys(rod).sort(), ['delta', 'last', 'phase', 'score', 'x', 'y'])
      assert.equal(rod.last, '')
      play.until(() => rod.phase === 'bite')
      play.step(i)
      assert.equal(rod.delta, points)
    }
  }
  assert.deepEqual(game.scores(), [11, 11])
})

test('fish · редкая щука даёт 4 очка, окно подсечки закрывается через 540 мс', () => {
  const game = fish(config(2, () => 0.99)),
    play = clock(game)
  play.step(0, 1)
  play.until(() => game.view().rods[0].phase === 'bite')
  play.advance(play.time + 520)
  assert.ok(game.view().rods.every((r) => r.phase === 'bite'))
  play.step(1)
  assert.deepEqual(
    game.view().rods.map((r) => r.last),
    ['Ушла!', 'Щука'],
  )
  assert.deepEqual(game.scores(), [0, 4])
  play.step(0)
  assert.deepEqual(game.scores(), [0, 4])
})

test('fish · подсечка в последнем кадре перед границей в 45 секунд', () => {
  const game = fish(config()),
    play = clock(game)
  play.advance(43780)
  play.step(1)
  play.advance(44980)
  assert.equal(game.view().rods[1].phase, 'bite')
  play.step(1)
  assert.equal(play.done, true)
  assert.deepEqual(game.scores(), [0, 1])
})

test('Вызов bot() во всех четырёх играх сохраняет состояние и позицию генератора', () => {
  for (const factory of [heat, reaction, tower, fish]) {
    let calls = 0
    const game = factory(
      config(4, () => {
        calls++
        return 0.2
      }),
    )
    const play = clock(game)
    for (let frame = 0; frame < 100; frame++) {
      const before = structuredClone(game.view())
      const count = calls
      for (let i = 0; i < 4; i++) {
        const command = game.bot(i, play.time + 20)
        assert.deepEqual(command, game.bot(i, play.time + 20))
      }
      assert.equal(calls, count)
      assert.deepEqual(game.view(), before)
      if (frame === 0) play.step(0)
      else play.step()
    }
  }
})
