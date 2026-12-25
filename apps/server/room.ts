import { randomInt, randomUUID } from 'node:crypto'
import {
  INTRO_MS, MAX_PLAYERS, MIN_PLAYERS, POINTS_BY_PLACE, RECONNECT_MS, RESULTS_MS,
  ROUND_MS, ROUNDS, type ClientMessage, type Engine, type ErrorCode, type Game, type Room,
} from '../../packages/shared/index.ts'
import type { Identity } from './auth.ts'

type Member = Room['players'][number] & {
  expires: number
  left: boolean
  seq: number
  engine?: Engine
}

function member({ id, name }: Identity): Member {
  return { id, name, total: 0, online: true, ready: false, expires: Infinity, left: false, seq: 0 }
}

function choose(games: readonly Game[]) {
  const pool = [...games]
  const order: Game[] = []
  while (pool.length && order.length < ROUNDS) {
    order.push(pool.splice(randomInt(pool.length), 1)[0]!)
  }
  return order
}

export class MatchRoom {
  readonly code: string
  readonly members: Member[]
  private host: string
  private phase: Room['phase'] = 'lobby'
  private order: Game[] = []
  private number = 0
  private roundId = ''
  private nextAt = Infinity
  private results: Room['results'] = []

  constructor(code: string, owner: Identity) {
    this.code = code
    this.host = owner.id
    this.members = [member(owner)]
  }

  find(id: string) {
    return this.members.find(p => p.id === id && !p.left)
  }

  private resetReady() {
    for (const p of this.members) p.ready = false
  }

  join(identity: Identity): ErrorCode | undefined {
    if (this.phase !== 'lobby') return 'BUSY'
    if (this.members.length >= MAX_PLAYERS) return 'FULL'
    this.members.push(member(identity))
    this.resetReady()
  }

  reconnect(p: Member) {
    p.online = true
    p.expires = Infinity
    if (!this.find(this.host)) this.host = p.id
  }

  disconnect(p: Member, now: number) {
    p.online = false
    p.expires = now + RECONNECT_MS
    if (this.phase === 'lobby') p.ready = false
  }

  leave(p: Member) {
    p.left = true
    p.online = false
    p.expires = Infinity
    p.engine = undefined
    if (this.phase === 'lobby') {
      this.members.splice(this.members.indexOf(p), 1)
      this.resetReady()
    }
    const remaining = this.members.filter(m => !m.left)
    if (!this.find(this.host)) this.host = (remaining.find(m => m.online) ?? remaining[0])?.id ?? ''
    if (this.phase !== 'lobby' && remaining.length < MIN_PLAYERS) this.finish()
  }

  handle(id: string, msg: ClientMessage, now: number, games: readonly Game[]): ErrorCode | undefined {
    const p = this.find(id)
    if (!p?.online) return 'FORBIDDEN'
    switch (msg.type) {
      case 'ready':
        if (this.phase !== 'lobby') return 'BUSY'
        p.ready = msg.value
        return
      case 'start':
        if (id !== this.host) return 'FORBIDDEN'
        if (this.phase !== 'lobby') return 'BUSY'
        if (!games.length || this.members.length < MIN_PLAYERS ||
            !this.members.every(m => m.online && m.ready)) return 'NOT_READY'
        this.order = choose(games)
        this.intro(now)
        return
      case 'press': {
        if (this.phase !== 'playing' || msg.roundId !== this.roundId || !p.engine ||
            msg.seq <= p.seq || now >= this.nextAt) return 'INVALID'
        const ms = now - (this.nextAt - ROUND_MS)
        if (ms < 0) return 'INVALID'
        p.seq = msg.seq
        const current = p.engine.view(ms)
        if (msg.task !== current.task || !current.buttons.some(b => b.id === msg.button && !b.disabled)) return
        p.engine.press({ task: msg.task, button: msg.button }, ms)
        return
      }
      case 'rematch':
        if (id !== this.host) return 'FORBIDDEN'
        if (this.phase !== 'finished') return 'BUSY'
        this.members.splice(0, this.members.length, ...this.members.filter(m => !m.left))
        for (const m of this.members) {
          m.total = 0
          m.seq = 0
        }
        this.resetReady()
        this.phase = 'lobby'
        this.order = []
        this.number = 0
        this.results = []
        return
      default:
        return 'INVALID'
    }
  }

  private intro(now: number) {
    this.phase = 'intro'
    this.number++
    this.roundId = randomUUID()
    this.nextAt = now + INTRO_MS
    this.results = []
    for (const m of this.members) m.seq = 0
  }

  private play() {
    const seed = randomInt(2 ** 32)
    for (const m of this.members) {
      if (!m.left) m.engine = this.order[this.number - 1]!.start(seed)
    }
    this.phase = 'playing'
    this.nextAt += ROUND_MS
  }

  private award() {
    const scores = this.members.filter(m => !m.left).map(m => ({
      player: m, score: m.engine!.score(ROUND_MS),
    }))
    this.results = scores.map(({ player, score }) => {
      const place = 1 + scores.filter(other => other.score > score).length
      const earned = POINTS_BY_PLACE[place - 1]!
      player.total += earned
      player.engine = undefined
      return { id: player.id, score, place, earned }
    }).sort((a, b) => a.place - b.place)
    this.phase = 'results'
    this.nextAt += RESULTS_MS
  }

  private finish() {
    this.phase = 'finished'
    this.nextAt = Infinity
    for (const m of this.members) m.engine = undefined
  }

  // Process deadlines in time order even if the event loop was delayed.
  advance(now: number) {
    while (true) {
      const expired = this.members.filter(m => m.expires <= Math.min(now, this.nextAt))
      if (expired.length) {
        for (const p of expired) this.leave(p)
      } else if (now < this.nextAt) return
      else if (this.phase === 'intro') this.play()
      else if (this.phase === 'playing') this.award()
      else if (this.number === this.order.length) this.finish()
      else this.intro(this.nextAt)
    }
  }

  snapshot(id: string, now: number): Room {
    const self = this.find(id)!
    const common = {
      code: this.code, hostId: this.host,
      players: this.members.map(({ id, name, online, ready, total }) => ({ id, name, online, ready, total })),
    }
    if (this.phase === 'lobby') return {
      ...common, phase: 'lobby', round: 0, game: null, roundId: null, title: '', rules: '',
      startsAt: null, endsAt: null, board: null, lastSeq: 0, results: [],
    }
    const game = this.order[this.number - 1]!
    const active = {
      ...common, game: game.id, title: game.title, rules: game.rules,
      round: this.number, roundId: this.roundId,
    }
    if (this.phase === 'intro') return {
      ...active, phase: 'intro', startsAt: this.nextAt, endsAt: this.nextAt + ROUND_MS,
      board: null, lastSeq: 0, results: [],
    }
    if (this.phase === 'playing') {
      const startsAt = this.nextAt - ROUND_MS
      return {
        ...active, phase: 'playing', startsAt, endsAt: this.nextAt, results: [],
        board: self.engine!.view(now - startsAt), lastSeq: self.seq,
      }
    }
    const done = { ...active, startsAt: null, board: null, lastSeq: self.seq, results: this.results }
    return this.phase === 'results'
      ? { ...done, phase: 'results', endsAt: this.nextAt }
      : { ...done, phase: 'finished', endsAt: null }
  }
}
