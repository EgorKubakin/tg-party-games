export type Player = 0 | 1
export type Pair<T> = [T, T]

export const LOCAL_GAMES = [
  { id: 'harbor', title: 'Пролив', icon: '↑', rule: 'Жми, чтобы менять полосу. Пропускай ящики мимо, а не через свой катер.', action: 'Сменить полосу', duration: 23 },
  { id: 'catapult', title: 'Катапульты', icon: '◉', rule: 'Держи, чтобы натянуть рычаг. Отпусти, когда шкала в светлой зоне цели.', action: 'Натянуть', duration: 25 },
  { id: 'puck', title: 'Аэрохоккей', icon: '✳', rule: 'Шайба общая. Нажми, когда она у твоей линии. Чем позже ударишь, тем быстрее полетит.', action: 'Ударить', duration: 28 },
] as const
export type LocalId = typeof LOCAL_GAMES[number]['id']
const other = (i: Player): Player => i === 0 ? 1 : 0
const both: Pair<Player> = [0, 1]
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

type Racer = { lane: Player, score: number, hit: number, dodge: number }
export type Barrier = { player: Player, lane: Player, at: number, id: number }
export type HarborView = { racers: Pair<Racer>, barriers: Barrier[], elapsed: number }
type Throw = { power: number, until: number, launched: number, hit: boolean }
type Archer = { score: number, held: boolean, start: number, ready: number, goal: number, shots: number, shot: Throw | null }
type Hockey = { x: number, y: number, vx: number, vy: number, serveAt: number, toward: Player, swings: Pair<number>, returns: number, score: Pair<number>, flash: number }
export type LocalView =
  | { id: 'harbor', scene: HarborView }
  | { id: 'catapult', scene: { elapsed: number, archers: Pair<Archer & {power: number}> } }
  | { id: 'puck', scene: Hockey & { elapsed: number } }
const targets = [.40, .65, .86, .51, .75, .93, .57, .81]
const centers = [0, .34, -.26, .15, -.41, .05] as const
const CHARGE = 1.25
const SWEET = .115
const PADDLE = .76
const GOAL = .99

export class LocalRound {
  level: typeof LOCAL_GAMES[number]
  elapsed = 0
  done = false
  pressed: Pair<boolean> = [false, false]
  private resolved = 0
  private lanes: Pair<Racer> = [
    { lane: 0, score: 0, hit: 0, dodge: 0 },
    { lane: 0, score: 0, hit: 0, dodge: 0 },
  ]
  private barriers: Barrier[] = []
  private archers: Pair<Archer> = both.map(() => ({
    score: 0, held: false, start: 0, ready: 0, goal: targets[0]!, shots: 0, shot: null,
  })) as Pair<Archer>
  private hockey: Hockey = { x: 0, y: 0, vx: .34, vy: 0, serveAt: .75, toward: 0, swings: [-1, -1], returns: 0, score: [0, 0], flash: 0 }

  constructor(id: LocalId, seed = 0) {
    this.level = LOCAL_GAMES.find(g => g.id === id)!
    // Both players face the same route, mirrored so left/right remains fair
    // when the second player reads the screen upside down.
    let s = seed >>> 0
    for (let i = 0, at = 3.3; at < this.level.duration; i++, at += 1.13 + (i % 3) * .17) {
      s = (1664525 * s + 1013904223) >>> 0
      const lane: Player = (s >>> 31) as Player
      for (const p of both) this.barriers.push({ player: p, lane, at, id: 2 * i + p })
    }
    const offset = (seed >>> 0) % targets.length
    for (const a of this.archers) a.goal = targets[offset]!
    this.targetOffset = offset
    this.hockey.toward = (seed & 1) as Player
  }
  private targetOffset = 0

  input(p: Player, held: boolean, cancel = false) {
    if (this.done || this.pressed[p] === held) return false
    this.pressed[p] = held
    const t = this.elapsed
    if (this.level.id === 'harbor') {
      if (held) this.lanes[p].lane = other(this.lanes[p].lane)
    } else if (this.level.id === 'catapult') {
      const a = this.archers[p]
      if (held && t >= a.ready) { a.held = true; a.start = t }
      else if (!held && a.held) {
        a.held = false
        if (!cancel) {
          const power = clamp((t - a.start) / CHARGE, 0, 1)
          const hit = Math.abs(power - a.goal) <= SWEET
          a.shot = { launched: t, until: t + .53, power, hit }
          a.ready = t + .78
        }
      }
    } else if (held) {
      const d = this.hockey
      if (t - d.swings[p] >= .48) d.swings[p] = t
    }
    return true
  }

  advance(seconds: number) {
    if (this.done || !Number.isFinite(seconds) || seconds <= 0) return
    const stop = Math.min(this.level.duration, this.elapsed + seconds)
    while (this.elapsed < stop) {
      const delta = Math.min(1 / 120, stop - this.elapsed)
      this.elapsed += delta
      if (this.level.id === 'harbor') this.advanceHarbor()
      else if (this.level.id === 'catapult') this.advanceCatapults()
      else this.advancePuck(delta)
    }
    this.done = this.elapsed >= this.level.duration
  }

  private advanceHarbor() {
    while (this.barriers[this.resolved] && this.barriers[this.resolved]!.at <= this.elapsed) {
      const c = this.barriers[this.resolved++]!
      const r = this.lanes[c.player]
      if (r.lane === c.lane) r.hit = this.elapsed + .42
      else { r.score++; r.dodge = this.elapsed + .28 }
    }
  }

  private advanceCatapults() {
    for (const a of this.archers) if (a.shot && a.shot.until <= this.elapsed) {
      if (a.shot.hit) {
        a.score++
        a.goal = targets[(this.targetOffset + ++a.shots) % targets.length]!
      }
      a.shot = null
    }
  }

  private advancePuck(dt: number) {
    const d = this.hockey
    if (this.elapsed < d.serveAt) return
    if (d.vy === 0) d.vy = d.toward === 0 ? .84 : -.84
    d.x += d.vx * dt
    d.y += d.vy * dt
    if (Math.abs(d.x) > .87) { d.x = clamp(d.x, -.87, .87); d.vx *= -1 }
    const defend: Player = d.vy > 0 ? 0 : 1
    const time = this.elapsed - d.swings[defend]
    if (Math.abs(d.y) >= PADDLE && time <= .28 && Math.abs(d.y) < GOAL) {
      // A late return goes faster. The wide paddles follow the puck position,
      // so all players can focus on the same readable timing window.
      const late = clamp((Math.abs(d.y) - PADDLE) / (GOAL - PADDLE), 0, 1)
      d.vy = -Math.sign(d.vy) * Math.min(2.15, Math.abs(d.vy) * 1.03 + .055 + .19 * late)
      d.vx = (centers[++d.returns % centers.length]! + (d.x > 0 ? -.38 : .38)) * (1.2 + late)
      d.y = Math.sign(d.y) * PADDLE
      d.flash = this.elapsed + .16
    } else if (Math.abs(d.y) >= GOAL) {
      d.score[other(defend)]++
      d.x = centers[d.score[0] + d.score[1] > 4 ? (d.score[0] + d.score[1]) % centers.length : 0]!
      d.y = 0
      d.vx = (d.score[0] + d.score[1]) % 2 ? -.43 : .39
      d.vy = 0
      d.serveAt = this.elapsed + .7
      d.toward = other(defend)
      d.returns = 0
      d.flash = this.elapsed + .45
    }
  }

  scores(): Pair<number> {
    if (this.level.id === 'harbor') return [this.lanes[0].score, this.lanes[1].score]
    if (this.level.id === 'catapult') return [this.archers[0].score, this.archers[1].score]
    return [...this.hockey.score]
  }

  view(): LocalView {
    const t = this.elapsed
    if (this.level.id === 'harbor') return { id: 'harbor', scene: {
      elapsed: t, racers: this.lanes, barriers: this.barriers.slice(Math.max(0, this.resolved - 2)).filter(c => c.at - t <= 2.4),
    } }
    if (this.level.id === 'catapult') return { id: 'catapult', scene: {
      elapsed: t, archers: this.archers.map(a => ({ ...a, power: a.held ? clamp((t - a.start) / CHARGE, 0, 1) : 0 })) as Pair<Archer & {power: number}>,
    } }
    return { id: 'puck', scene: { ...this.hockey, elapsed: t } }
  }
}

export function matchCredits([a, b]: Pair<number>): Pair<number> {
  return a === b ? [1, 1] : a > b ? [2, 0] : [0, 2]
}

