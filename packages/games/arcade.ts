import type { ArcadeGameId, Control, Simulation } from '../shared/game.ts'

type Side = 0 | 1
export const arcadeColors = ['#f48666', '#9adacb', '#ffd67e', '#b2a1ff'] as const
export const arcadeCatalog = {
  'harbor-duel': { action: 'Сменить полосу', duration: 23000 },
  'catapult-duel': { action: 'Натянуть и отпустить', duration: 25000 },
  'puck-duel': { action: 'Ударить шайбу', duration: 28000 },
} as const satisfies Record<ArcadeGameId, { action: string, duration: number }>
export type HarborScene = {
  elapsed: number
  racers: { lane: Side, score: number, hit: number, dodge: number, last: number }[]
  barriers: { player: number, lane: Side, at: number, id: number }[]
}
export type Shot = { power: number, launched: number, until: number, hit: boolean, goal: number }
export type CatapultScene = {
  elapsed: number,
  archers: { score: number, power: number, goal: number, starts: number, ready: number, shot: Shot | null }[],
}
export type PuckScene = {
  elapsed: number,
  x: number, y: number, vx: number, vy: number, serveAt: number,
  toward: Side, defender: number, swings: number[], scores: number[], flash: number,
}
export type ArcadeScene =
  | { kind: 'harbor-duel', data: HarborScene }
  | { kind: 'catapult-duel', data: CatapultScene }
  | { kind: 'puck-duel', data: PuckScene }
const CHARGE = 1.4
const SWEET = .135
const PADDLE = .57
const GOAL = .99
const WALL = .87
const goals = [.41, .66, .86, .51, .74, .92, .57, .81]
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const opposite = (side: Side): Side => side === 0 ? 1 : 0
const flip = opposite
const toTeam = (seat: number): Side => (seat % 2) as Side
type Pad = { held: boolean, seq: number }

function reboundX(x: number) {
  // Reflect a straight flight off the two arena walls at arbitrary future t.
  const length = 2 * WALL
  const stop = (((x + WALL) % (2 * length)) + 2 * length) % (2 * length)
  return (stop <= length ? stop : 2 * length - stop) - WALL
}

export function startArcade(id: ArcadeGameId, seed: number, players: number): Simulation {
  if (!Number.isInteger(players) || players < 2 || players > 4 || !Number.isInteger(seed)) throw new RangeError('Требуются seed и от двух до четырёх игроков')
  if (id === 'puck-duel' && players === 3) throw new RangeError('Аэрохоккей для двух или четырёх')
  const n = players
  const duration = arcadeCatalog[id].duration
  const pads: Pad[] = Array.from({ length: n }, () => ({ held: false, seq: -1 }))
  const rng = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 0x1_0000_0000
  }
  const route: { lane: Side, at: number }[] = []
  if (id === 'harbor-duel') {
    for (let at = 3.2; at * 1000 < duration; at += 1.18 + .52 * rng()) {
      route.push({ lane: rng() >= .5 ? 1 : 0, at })
    }
  }
  const racers: HarborScene['racers'] = Array.from({ length: n }, () => ({ lane: 0, score: 0, hit: 0, dodge: 0, last: -1 }))
  const offset = Math.floor(rng() * goals.length)
  const archers = Array.from({ length: n }, () => ({ score: 0, goal: goals[offset]!, starts: -1, ready: 0, aim: 0, shot: null as Shot | null }))

  const puck: PuckScene = { elapsed: 0, x: 0, y: 0, vx: .31, vy: 0, serveAt: .85,
    toward: rng() >= .5 ? 1 : 0, defender: -1, swings: Array(n).fill(-1), scores: Array(n).fill(0), flash: 0 }
  const team: [number, number] = [0, 0]
  const consumed = Array(n).fill(-1) as number[]
  let hitCount = 0, routeCursor = 0, clock = 0, t = 0, done = false

  function setDefender() {
    const sign = puck.toward === 0 ? 1 : -1
    const tToLine = Math.max(0, (sign * PADDLE - puck.y) / (puck.vy || .8 * sign))
    const x = reboundX(puck.x + puck.vx * tToLine)
    puck.defender = puck.toward + (n === 4 && x >= 0 ? 2 : 0)
  }
  if (id === 'puck-duel') setDefender()

  function tickPuck(dt: number) {
    if (t < puck.serveAt) return
    if (puck.vy === 0) {
      puck.vy = puck.toward === 0 ? .8 : -.8
      setDefender()
    }
    puck.x += puck.vx * dt
    puck.y += puck.vy * dt
    if (Math.abs(puck.x) > WALL) { puck.x = reboundX(puck.x); puck.vx = -puck.vx }
    const distance = Math.abs(puck.y)
    const pressure = t - puck.swings[puck.defender]!
    if (distance >= PADDLE && distance < GOAL && pressure >= 0 && pressure <= .44 && puck.swings[puck.defender]! > consumed[puck.defender]!) {
      // The late end of a broad intercept window carries a stronger return.
      const late = clamp((distance - PADDLE) / (GOAL - PADDLE), 0, 1)
      puck.vy = -Math.sign(puck.vy) * Math.min(1.95, Math.abs(puck.vy) * 1.02 + .07 + .24 * late)
      puck.vx = (.34 + .29 * rng() + .43 * late) * (puck.x > 0 ? -1 : 1)
      puck.y = Math.sign(puck.y) * PADDLE
      puck.toward = opposite(puck.toward)
      // Previous strike cannot accidentally fire a second time on a rapid return.
      consumed[puck.defender] = puck.swings[puck.defender]!
      setDefender()
      puck.flash = t + .18
      hitCount++
    } else if (distance >= GOAL) {
      const winner = opposite(puck.toward)
      team[winner]++
      puck.scores = Array.from({ length: n }, (_, i) => team[toTeam(i)])
      puck.toward = winner
      puck.x = Number(((rng() - .5) * .44).toFixed(3))
      puck.y = 0
      puck.vx = (.33 + rng() * .28) * ((team[0] + team[1] + hitCount) % 2 ? -1 : 1)
      puck.vy = 0
      puck.serveAt = t + .83
      puck.flash = t + .38
      setDefender()
    }
  }

  function tick(dt: number) {
    if (id === 'harbor-duel') {
      while (route[routeCursor] && route[routeCursor]!.at <= t) {
        const obstacle = route[routeCursor++]!
        for (const seat of racers) {
          if (seat.lane === obstacle.lane) seat.hit = t + .44
          else { seat.score++; seat.dodge = t + .3 }
        }
      }
    } else if (id === 'catapult-duel') {
      for (const a of archers) if (a.shot && a.shot.until <= t) {
        if (a.shot.hit) { a.score++; a.goal = goals[(offset + ++a.aim) % goals.length]! }
        a.shot = null
      }
    } else tickPuck(dt)
  }

  function advance(until: number) {
    if (!Number.isFinite(until) || until < clock || done) return
    const end = Math.min(duration, Math.floor(until))
    while (clock < end) {
      const step = Math.min(10, end - clock)
      clock += step
      t = clock / 1000
      tick(step / 1000)
    }
    done = clock >= duration
  }

  function edge(seat: number, held: boolean, cancel: boolean) {
    const p = pads[seat]!
    if (p.held === held) return
    p.held = held
    if (id === 'harbor-duel') {
      const boat = racers[seat]!
      if (held && t - boat.last >= .16) { boat.lane = flip(boat.lane); boat.last = t }
    } else if (id === 'catapult-duel') {
      const a = archers[seat]!
      if (held && t >= a.ready) a.starts = t
      else if (!held && a.starts >= 0) {
        const power = clamp((t - a.starts) / CHARGE, 0, 1)
        a.starts = -1
        if (!cancel) {
          a.shot = { launched: t, until: t + .55, power, hit: Math.abs(power - a.goal) <= SWEET, goal: a.goal }
          a.ready = t + .81
        }
      }
    } else if (held && t >= puck.serveAt && t - puck.swings[seat]! >= .52) {
      puck.swings[seat] = t
    }
  }

  function input(seat: number, seq: number, c: Control, until: number) {
    if (!Number.isInteger(seat) || !pads[seat] || !Number.isSafeInteger(seq) || seq <= pads[seat]!.seq ||
        !Number.isFinite(until) || until < clock || c.x !== 0 ||
        (c.y !== 0 && (c.y !== -1 || c.held)) || typeof c.held !== 'boolean') return false
    advance(until)
    if (done) return false
    pads[seat]!.seq = seq
    edge(seat, c.held, c.y === -1)
    return true
  }
  function release(seat: number, until: number) {
    if (!Number.isInteger(seat) || !pads[seat] || until < clock || !Number.isFinite(until)) return
    advance(until)
    if (!done) edge(seat, false, true)
  }

  function snapshot(): ArcadeScene {
    if (id === 'harbor-duel') {
      const barriers: HarborScene['barriers'] = []
      for (let i = Math.max(0, routeCursor - 1); route[i] && route[i]!.at - t <= 2.4; i++) {
        const item = route[i]!
        if (t - item.at <= .35) for (let player = 0; player < n; player++) barriers.push({ player, ...item, id: i * n + player })
      }
      return { kind: id, data: { elapsed: t, racers: racers.map(r => ({ ...r })), barriers } }
    }
    if (id === 'catapult-duel') return { kind: id, data: { elapsed: t, archers: archers.map(a => ({
      score: a.score, goal: a.goal, starts: a.starts, ready: a.ready, shot: a.shot && { ...a.shot },
      power: a.starts < 0 ? 0 : clamp((t - a.starts) / CHARGE, 0, 1),
    })) } }
    return { kind: id, data: { ...puck, elapsed: t, swings: [...puck.swings], scores: [...puck.scores] } }
  }

  return {
    advance, input, release, get done() { return done }, get ms() { return clock },
    view: () => ({ id, ms: clock, done, scores: id === 'harbor-duel' ? racers.map(r => r.score) :
      id === 'catapult-duel' ? archers.map(a => a.score) : [...puck.scores], scene: snapshot() }),
  }
}

