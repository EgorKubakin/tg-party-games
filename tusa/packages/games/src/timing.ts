import { clamp, dt, type Bot, type Config, type Game } from './model.ts'

const button = (held: boolean): Bot => ({ x: 0, y: 0, held })
const tenth = (v: number) => Math.round(v * 10) / 10

// Sample stable bot decisions by player and attempt. Observing a bot twice or
// replacing it with a human must never advance the game generator.
function decisions(random: Config['random']) {
  const key = Math.floor(random() * 0x100000000)
  return (i: number, attempt: number, option = 0) => {
    let h =
      key ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(attempt + 1, 0x85ebca77) ^ Math.imul(option, 0xc2b2ae3d)
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
    return ((h ^ (h >>> 16)) >>> 0) / 0x100000000
  }
}

type Car = { distance: number; speed: number; heat: number; lock: number; gas: boolean }
export type HeatView = { finish: number; cars: Car[] }

export function heat({ n, random }: Config): Game<HeatView> {
  const finish = 1200
  const cars = Array.from({ length: n }, (): Car => ({ distance: 0, speed: 0, heat: 0, lock: 0, gas: false }))
  const choice = decisions(random)
  let done = false
  return {
    view: () => ({ finish, cars }),
    scores: () => cars.map((car) => Math.floor(car.distance)),
    tick(_ms, controls) {
      if (done) return true
      cars.forEach((car, i) => {
        car.gas = !car.lock && controls[i].held
        if (car.lock) {
          car.lock -= 20
          car.heat = Math.max(0, tenth(car.heat - 0.8))
          car.speed = Math.max(35, car.speed - 2)
        } else if (car.gas) {
          car.speed = Math.min(200, car.speed + 1)
          car.heat = tenth(car.heat + 0.4)
          if (car.heat >= 100) {
            car.lock = 1800
            car.gas = false
          }
        } else {
          // In gear at idle the car rolls forward even if its owner disconnects.
          car.speed = tenth(car.speed + clamp(65 - car.speed, -0.8, 0.4))
          car.heat = Math.max(0, tenth(car.heat - 0.6))
        }
        car.distance = Math.min(finish, car.distance + (car.speed * dt) / 3.6)
      })
      done = cars.some((car) => car.distance === finish)
      return done
    },
    bot(i, ms) {
      const car = cars[i]
      const lap = Math.floor(ms / 4600)
      const threshold = car.gas ? 84 + choice(i, lap) * 14 : 38 + choice(i, lap, 1) * 26
      return button(!car.lock && car.heat < threshold)
    },
  }
}

export type ReactionView = {
  phase: 'wait' | 'signal' | 'result'
  symbol: string
  target: boolean
  round: number
  scores: number[]
  delta: number[]
  locked: boolean[]
}

export function reaction({ n, random }: Config): Game<ReactionView> {
  const choice = decisions(random)
  const decoys = ['◆', '▲', '●', '✚']
  const delay = () => 600 + 20 * Math.floor(random() * 31)
  const state: ReactionView = {
    phase: 'wait',
    symbol: '',
    target: false,
    round: 1,
    scores: Array(n).fill(0),
    delta: Array(n).fill(0),
    locked: Array(n).fill(false),
  }
  let until = delay(),
    shownAt = 0,
    consecutiveDecoys = 0,
    done = false
  function result(ms: number) {
    state.phase = 'result'
    state.locked.fill(true)
    until = ms + 520
  }
  return {
    view: () => state,
    scores: () => [...state.scores],
    tick(ms, controls) {
      if (done) return true

      // The host queues input from [ms-20, ms). Judge it against the signal
      // visible then, before revealing the next one. Same-tick winners tie.
      let success = false
      for (let i = 0; i < n; i++) {
        if (!controls[i].tap || state.locked[i]) continue
        state.locked[i] = true
        state.delta[i] = state.target ? 1 : -1
        state.scores[i] += state.delta[i]
        if (state.target) success = true
      }
      if (success) {
        result(ms)
        done = state.scores.some((score) => score >= 7)
      }
      if (ms >= until) {
        if (state.phase === 'result') {
          state.round++
          state.phase = 'wait'
          state.delta.fill(0)
          state.locked.fill(false)
          state.symbol = ''
          state.target = false
          until = ms + delay()
        } else if (state.phase === 'wait') {
          state.phase = 'signal'
          state.target = consecutiveDecoys === 2 || random() < 0.64
          consecutiveDecoys = state.target ? 0 : consecutiveDecoys + 1
          state.symbol = state.target ? '★' : decoys[Math.floor(random() * decoys.length)]
          shownAt = ms
          until = ms + 900
        } else result(ms)
      }

      return done
    },
    bot(i, ms) {
      if (state.phase !== 'signal' || state.locked[i]) return button(false)
      const responds = choice(i, state.round) < (state.target ? 0.97 : 0.08)
      const latency = 240 + 320 * choice(i, state.round, 1)
      return button(responds && ms - shownAt >= latency)
    },
  }
}

type Block = { x: number; w: number }
type Lane = { blocks: Block[]; moving: Block; alive: boolean; perfect: number; score: number }
export type TowerView = { lanes: Lane[] }

export function tower({ n, random }: Config): Game<TowerView> {
  const choice = decisions(random)
  const width = 200
  const initial = random() < 0.5 ? 1 : -1
  const lanes = Array.from({ length: n }, (): Lane => ({
    blocks: [{ x: 44, w: 112 }],
    moving: { x: initial === 1 ? 0 : 88, w: 112 },
    alive: true,
    perfect: 0,
    score: 0,
  }))
  const directions: number[] = Array(n).fill(initial)
  const stride = (score: number) => Math.min(42, 19 + score) / 10
  let done = false

  function place(lane: Lane, i: number) {
    const top = lane.blocks[lane.score]
    const block = lane.moving
    const left = Math.max(top.x, block.x)
    const right = Math.min(top.x + top.w, block.x + block.w)
    const support = tenth(right - left)
    if (support < 3) {
      lane.alive = false
      lane.perfect = 0
      return
    }
    // A small snap zone keeps exact alignment possible at maximum speed.
    const perfect = Math.abs(block.x - top.x) <= 3
    const next = perfect ? { ...top } : { x: left, w: support }
    lane.blocks.push(next)
    lane.score++
    lane.perfect = perfect ? 340 : 0
    // Start from the farther edge to avoid stacking by spamming at a wall.
    const centre = tenth(next.x + next.w / 2)
    const dir = centre === width / 2 ? -directions[i] : centre > width / 2 ? 1 : -1
    directions[i] = dir
    lane.moving = { x: dir === 1 ? 0 : tenth(width - next.w), w: next.w }
  }

  return {
    view: () => ({ lanes }),
    scores: () => lanes.map((l) => l.score),
    tick(ms, controls) {
      if (done) return true
      lanes.forEach((lane, i) => {
        if (!lane.alive) return
        if (controls[i].tap) {
          place(lane, i)
          return
        }
        lane.perfect = Math.max(0, lane.perfect - 20)
        const block = lane.moving
        const limit = tenth(width - block.w)
        const x = tenth(block.x + directions[i] * stride(lane.score))
        if (x < 0 || x > limit) directions[i] *= -1
        block.x = x < 0 ? -x : x > limit ? tenth(2 * limit - x) : x
      })
      done = ms >= 45000 || lanes.every((lane) => !lane.alive)
      return done
    },
    bot(i) {
      const lane = lanes[i]
      if (!lane.alive) return button(false)
      const k = lane.score
      const error = (choice(i, k) + choice(i, k, 1) - 1) * (14 + k * 0.3)
      const target = clamp(lane.blocks[k].x + error, 0, width - lane.moving.w)
      return button(Math.abs(lane.moving.x - target) <= stride(k))
    },
  }
}

type Rod = {
  x: number
  y: number
  phase: 'ready' | 'wait' | 'nibble' | 'bite' | 'result'
  score: number
  delta: number
  last: string
}
export type FishView = { rods: Rod[] }

const species = [
  { name: 'Карась', points: 1, window: 900 },
  { name: 'Окунь', points: 2, window: 720 },
  { name: 'Щука', points: 4, window: 540 },
]
type Catch = { kind: (typeof species)[number]; wait: number; nibble: number }

export function fish({ n, random }: Config): Game<FishView> {
  const choice = decisions(random)
  const spots =
    n === 2
      ? [
          [270, 300],
          [690, 300],
        ]
      : n === 3
        ? [
            [225, 230],
            [735, 230],
            [480, 415],
          ]
        : [
            [270, 180],
            [690, 180],
            [270, 415],
            [690, 415],
          ]
  const rods = spots.map(([x, y]): Rod => ({ x, y, phase: 'ready', score: 0, delta: 0, last: '' }))
  const stages = rods.map(() => ({ since: 0, casts: 0 }))
  const catches: Catch[] = []
  const bag: number[] = []
  let done = false

  // Every player's k-th cast has the same difficulty and value, regardless of
  // their timing. Each bag guarantees a rare catch without exposing its order.
  function catchAt(index: number) {
    if (!catches[index]) {
      if (!bag.length) bag.push(0, 0, 0, 1, 1, 2)
      const [id] = bag.splice(Math.floor(random() * bag.length), 1)
      catches[index] = {
        kind: species[id],
        wait: 860 + 20 * Math.floor(random() * 70),
        nibble: 320 + 20 * Math.floor(random() * 31),
      }
    }
    return catches[index]
  }

  function play(rod: Rod, i: number, ms: number, tap: boolean) {
    const stage = stages[i]
    const age = ms - stage.since
    function phase(value: Rod['phase']) {
      rod.phase = value
      stage.since = ms
    }
    function result(last: string, delta = 0) {
      rod.delta = delta
      rod.score += delta
      rod.last = last
      phase('result')
    }
    if (rod.phase === 'result') {
      if (age >= 800) {
        phase('ready')
        rod.delta = 0
        rod.last = ''
      }
      return
    }
    if (rod.phase === 'ready') {
      if (tap) {
        catchAt(stage.casts++)
        phase('wait')
      }
      return
    }
    const current = catches[stage.casts - 1]
    if (tap) {
      if (rod.phase === 'bite') result(current.kind.name, current.kind.points)
      else result('Спугнули!')
      return
    }
    if (rod.phase === 'wait' && age >= current.wait) phase('nibble')
    else if (rod.phase === 'nibble' && age >= current.nibble) phase('bite')
    else if (rod.phase === 'bite' && age >= current.kind.window) result('Ушла!')
  }
  return {
    view: () => ({ rods }),
    scores: () => rods.map((r) => r.score),
    tick(ms, controls) {
      if (done) return true
      rods.forEach((rod, i) => play(rod, i, ms, controls[i].tap))
      done = ms >= 45000
      return done
    },
    bot(i, ms) {
      const { since, casts } = stages[i]
      const age = ms - since
      switch (rods[i].phase) {
        case 'ready':
          return button(age >= 260 + choice(i, casts) * 380)
        case 'nibble':
          return button(age >= 240 && choice(i, casts, 1) < 0.06)
        case 'bite':
          return button(age >= 250 + choice(i, casts, 2) * 370)
        default:
          return button(false)
      }
    },
  }
}
