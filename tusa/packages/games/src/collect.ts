import { aim, clamp, dist } from './model.ts'
import type { Config, Control, Game, Point } from './model.ts'
import { dash, runner, travel } from './motion.ts'
import type { Runner } from './motion.ts'

type Courier = Runner & { cargo: number; stun: number }
type Rock = Point & { r: number }
export type Gold = { actors: Courier[]; bases: Point[]; coins: Point[]; baseRadius: number }
export type Space = {
  actors: Courier[]
  stations: Point[]
  crystals: Point[]
  baseRadius: number
  asteroid: Rock
  debris: Rock[]
}

function docks(n: number) {
  if (n === 2)
    return [
      { x: 90, y: 300 },
      { x: 870, y: 300 },
    ]
  if (n === 3)
    return [
      { x: 90, y: 300 },
      { x: 685, y: 95 },
      { x: 685, y: 505 },
    ]
  return [
    { x: 90, y: 90 },
    { x: 870, y: 510 },
    { x: 870, y: 90 },
    { x: 90, y: 510 },
  ]
}

// The map, loose items, and inventories belong to one round, never to a player.
function field({ n, random }: Config, asteroid?: Rock) {
  const bases = docks(n)
  const baseRadius = asteroid ? 43 : 46
  const actors = bases.map((b) => ({ ...runner(b), cargo: 0, stun: 0 }))
  const items: Point[] = []
  const locked = new Map<Point, number>()
  const targetLoads = bases.map(() => 2 + Math.floor(random() * 3))

  // Give each home region a turn, even on an asymmetric three-player map.
  let sector = Math.floor(random() * n)
  function spawn() {
    sector = (sector + 1) % n
    for (let k = 0; k < 40; k++) {
      const p = { x: 38 + 884 * random(), y: 38 + 524 * random() }
      if (asteroid && dist(asteroid, p) < asteroid.r + 50) continue
      if (bases.some((b) => dist(b, p) < 102) || actors.some((a) => dist(a, p) < 48)) continue
      if (items.some((c) => dist(p, c) < 42)) continue
      const nearest = dist(p, bases[sector])
      if (bases.some((b) => dist(p, b) < nearest)) continue
      items.push(p)
      return
    }
  }

  for (let k = 0; k < n * 3 + 5; k++) spawn()

  function drop(a: Courier, ms: number) {
    const count = Math.ceil(a.cargo / 2)
    a.cargo -= count
    const start = random() * Math.PI * 2
    for (let k = 0; k < count; k++) {
      const angle = start + (k * Math.PI * 2) / count
      const p = {
        x: clamp(a.x + 68 * Math.cos(angle), 18, 942),
        y: clamp(a.y + 68 * Math.sin(angle), 18, 582),
      }
      // The base is drawn above the ground. Keep spilled coins outside its rim.
      for (const b of bases) {
        if (dist(b, p) >= baseRadius + 14) continue
        const out = aim(b, p)
        if (!out.x && !out.y) out.x = 1
        p.x = b.x + out.x * (baseRadius + 14)
        p.y = b.y + out.y * (baseRadius + 14)
      }
      items.push(p)
      locked.set(p, ms + 400)
    }
  }

  function collect(ms: number) {
    for (let j = items.length - 1; j >= 0; j--) {
      const item = items[j]
      if ((locked.get(item) ?? 0) > ms) continue
      let nearest = Infinity,
        owner = -1
      for (let i = 0; i < n; i++) {
        const a = actors[i]
        if (a.stun) continue
        const d = dist(item, a)
        if (d > 28) continue
        if (Math.abs(d - nearest) < 1e-6) owner = -1
        else if (d < nearest) {
          owner = i
          nearest = d
        }
      }
      // A disputed item stays on the map until a single player is closer.
      if (owner === -1) continue
      actors[owner].cargo++
      locked.delete(item)
      items.splice(j, 1)
    }
    actors.forEach((a, i) => {
      if (!a.stun && a.cargo && dist(a, bases[i]) <= baseRadius) {
        a.score += a.cargo
        a.cargo = 0
      }
    })
    if (ms % 520 === 0 && items.length < n * 5 + 6) spawn()
  }

  function move(controls: Control[]) {
    actors.forEach((a, i) => {
      a.stun = Math.max(a.stun - 20, 0)
      const scale = dash(a, controls[i], !!a.stun)
      const speed = asteroid ? 260 / (1 + a.cargo * 0.24) : 213
      travel(a, controls[i], speed * scale, 18, a.stun ? 0.13 : asteroid ? 0.19 : 0.48)
    })
  }

  function target(i: number, ms: number) {
    const a = actors[i],
      home = bases[i]
    if (a.cargo && (ms > 55_000 || a.cargo >= targetLoads[i])) return home
    let best = a.cargo ? 155 + dist(home, a) * 0.54 : Infinity
    let destination: Point = home
    for (const p of items) {
      if ((locked.get(p) ?? 0) > ms) continue
      let cost = dist(a, p) + dist(home, p) * 0.22
      if (actors.some((b, j) => i !== j && dist(b, p) < 65)) cost += 65
      if (cost < best) {
        best = cost
        destination = p
      }
    }
    return destination
  }

  return { actors, bases, baseRadius, items, move, collect, drop, target }
}

export function gold(config: Config): Game<Gold> {
  const { actors, items: coins, bases, baseRadius, move, collect, drop, target } = field(config)
  const grace = actors.map(() => 0)
  return {
    tick(ms, controls) {
      move(controls)
      // Gather all impulses before resolving a pile-up. Charge a single loss per player.
      const hits = actors.map(() => ({ x: 0, y: 0, hit: false }))
      for (let i = 0; i < actors.length; i++) {
        for (let j = i + 1; j < actors.length; j++) {
          const a = actors[i],
            b = actors[j]
          if (ms < grace[i] || ms < grace[j] || dist(a, b) > 36) continue
          const v = aim(a, b)
          if (!v.x && !v.y) v.x = 1
          hits[i].x -= v.x
          hits[i].y -= v.y
          hits[j].x += v.x
          hits[j].y += v.y
          hits[i].hit = hits[j].hit = true
        }
      }
      hits.forEach((h, i) => {
        if (!h.hit) return
        const a = actors[i]
        grace[i] = ms + 850
        a.stun = 280
        a.boost = 0
        a.vx = 350 * h.x
        a.vy = 350 * h.y
        drop(a, ms)
      })
      collect(ms)
      return ms >= 60_000
    },
    scores: () => actors.map((a) => a.score),
    view: () => ({ actors, coins, bases, baseRadius }),
    bot(i, ms) {
      const a = actors[i],
        p = target(i, ms)
      const v = aim(a, p, !a.cd && !a.stun && dist(a, p) > 130)
      if (a.cargo) {
        for (const b of actors) {
          if (b === a || dist(a, b) >= 70) continue
          const away = aim(b, a)
          return aim({ x: 0, y: 0 }, { x: v.x + away.x * 0.8, y: v.y + away.y * 0.8 })
        }
      }
      return v
    },
  }
}

export function space(config: Config): Game<Space> {
  const asteroid = { x: 480, y: 300, r: 100 }
  const {
    actors,
    items: crystals,
    bases: stations,
    baseRadius,
    move,
    collect,
    target,
  } = field(config, asteroid)
  const orbits = [0, 1, 2].map(() => config.random() * Math.PI * 2)
  function rocks(ms: number) {
    return Array.from({ length: 8 }, (_, j) => {
      const lane = j % 3
      const angle =
        orbits[lane] +
        ms * [0.00086, -0.00062, 0.00042][lane] +
        (Math.floor(j / 3) * Math.PI * 2) / (lane === 2 ? 2 : 3)
      return {
        x: 480 + (162 + lane * 94) * Math.cos(angle),
        y: 300 + (144 + lane * 60) * Math.sin(angle),
        r: 12 + lane * 3,
      }
    })
  }
  let debris = rocks(0)
  const grace = actors.map(() => 0)
  return {
    tick(ms, controls) {
      debris = rocks(ms)
      move(controls)
      actors.forEach((a, i) => {
        if (dist(a, asteroid) < asteroid.r + 18) {
          const out = aim(asteroid, a)
          a.x = asteroid.x + out.x * (asteroid.r + 18)
          a.y = asteroid.y + out.y * (asteroid.r + 18)
          const normal = a.vx * out.x + a.vy * out.y
          a.vx -= normal * out.x
          a.vy -= normal * out.y
        }
        if (ms < grace[i] || dist(stations[i], a) < 70) return
        const hit = debris.find((rock) => dist(a, rock) < rock.r + 18)
        if (!hit) return
        const away = aim(hit, a)
        a.stun = 440
        a.boost = 0
        a.vx = away.x * 355
        a.vy = away.y * 355
        a.cargo = Math.max(0, a.cargo - 1)
        grace[i] = ms + 1300
      })
      collect(ms)
      return ms >= 60_000
    },
    scores: () => actors.map((a) => a.score),
    view: () => ({ actors, crystals, stations, baseRadius, asteroid, debris }),
    bot(i, ms) {
      const a = actors[i],
        p = target(i, ms)
      const out = aim(asteroid, a)
      const v = aim(a, p, !a.cd && !a.stun && dist(a, p) > 165)
      // When the direct route would cross the asteroid, follow the closer tangent.
      const dot = out.x * v.x + out.y * v.y
      if (
        dot < 0 &&
        dist(a, asteroid) * Math.sqrt(Math.max(0, 1 - dot * dot)) < 128 &&
        dist(a, asteroid) < 176 &&
        dist(p, a) > 68
      ) {
        const sign = out.x * v.y - out.y * v.x >= 0 ? 1 : -1
        return { x: -sign * out.y, y: sign * out.x, held: false }
      }
      const rock = debris.find((r) => dist(a, r) < r.r + 44)
      if (!rock) return v
      const away = aim(rock, a)
      return aim({ x: 0, y: 0 }, { x: v.x + away.x * 0.95, y: v.y + away.y * 0.95 })
    },
  }
}
