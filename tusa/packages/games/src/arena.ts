import { actor, aim, clamp, dist, dt, idle, ring } from './model.ts'
import type { Actor, Config, Control, Game, Point } from './model.ts'

const center = { x: 480, y: 300 }
const radius = 19
const bounds = { left: 60, right: 900, top: 50, bottom: 550 }
type Roster = { actors: Actor[]; cooldown: number[] }

function timers(n: number) {
  return Array.from({ length: n }, () => 0)
}
function countdown(cooldown: number[]) {
  for (let i = 0; i < cooldown.length; i++) cooldown[i] = Math.max(0, cooldown[i] - 20)
}
function stride(a: Actor, c: Control, speed: number, response: number) {
  a.vx += (speed * c.x - a.vx) * response
  a.vy += (speed * c.y - a.vy) * response
}
function dash(a: Actor, c: Control, power: number) {
  let d: Point = c
  if (Math.hypot(c.x, c.y) < 0.02) {
    const speed = Math.hypot(a.vx, a.vy)
    d = speed > 1 ? { x: a.vx / speed, y: a.vy / speed } : aim(a, center)
  }
  a.vx += d.x * power
  a.vy += d.y * power
}
function integrate(a: Actor) {
  a.x += a.vx * dt
  a.y += a.vy * dt
}
function walls(a: Actor) {
  const x = clamp(a.x, bounds.left + radius, bounds.right - radius)
  const y = clamp(a.y, bounds.top + radius, bounds.bottom - radius)
  if (x !== a.x) a.vx = 0
  if (y !== a.y) a.vy = 0
  a.x = x
  a.y = y
}

/** Resolve every contact against the same snapshot before applying impulses. */
function collisions(actors: Actor[], bounce: number, extra: number, heights?: number[]) {
  const contacts: { i: number; j: number; gap: number }[] = []
  const delta = actors.map(() => actor(0, 0))
  for (let i = 0; i < actors.length; i++) {
    for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i],
        b = actors[j]
      if (!a.alive || !b.alive || (heights && Math.abs(heights[i] - heights[j]) > 25)) continue
      const gap = dist(a, b)
      if (gap > radius * 2) continue
      contacts.push({ i, j, gap })
      const normal = gap === 0 ? { x: 1, y: 0 } : aim(a, b)
      const closing = (a.vx - b.vx) * normal.x + (a.vy - b.vy) * normal.y
      const speed = closing > 0 ? ((1 + bounce) * closing) / 2 + extra : 0
      const half = radius - gap / 2
      for (const k of [i, j]) {
        const s = k === j ? 1 : -1
        delta[k].x += s * normal.x * half
        delta[k].y += s * normal.y * half
        delta[k].vx += s * normal.x * speed
        delta[k].vy += s * normal.y * speed
      }
    }
  }
  actors.forEach((a, i) => {
    a.x += delta[i].x
    a.y += delta[i].y
    a.vx += delta[i].vx
    a.vy += delta[i].vy
  })
  return contacts
}

/** Each survivor gains one point per eliminated opponent. Simultaneous falls tie. */
function survival(actors: Actor[]) {
  const remaining = actors.filter((a) => a.alive).length
  for (const a of actors) {
    if (a.alive) a.score = actors.length - remaining
    else a.vx = a.vy = 0
  }
  return remaining <= 1
}
function closest(actors: Actor[], i: number, phase = 0) {
  let target: Actor | undefined
  let best = Infinity
  for (const other of actors) {
    if (other === actors[i] || !other.alive) continue
    // Break equidistant AI targets by heading instead of player order.
    const gap = dist(other, actors[i]) + 1e-6 * (other.x * Math.cos(phase) + other.y * Math.sin(phase))
    if (gap < best) {
      target = other
      best = gap
    }
  }
  return target
}
function predict(a: Actor, t: number) {
  return { x: a.x + a.vx * t, y: a.y + a.vy * t }
}

export function ice({ n, random }: Config): Game<Roster & { rx: number; ry: number }> {
  const actors = ring(n, 160)
  for (const a of actors) a.y = center.y + ((a.y - center.y) * 256) / 414
  const cooldown = timers(n)
  const phase = actors.map(() => random() * Math.PI * 2)
  let rx = 414,
    ry = 256
  function edge(a: Point) {
    return Math.hypot((a.x - center.x) / rx, (a.y - center.y) / ry)
  }
  return {
    view: () => ({ actors, cooldown, rx, ry }),
    scores: () => actors.map((a) => a.score),
    tick(ms, controls) {
      const scale = Math.max(0, 1 - ms / 48000)
      rx = 414 * scale
      ry = 256 * scale
      countdown(cooldown)
      actors.forEach((a, i) => {
        if (!a.alive) return
        const c = controls[i]
        stride(a, c, 422, 0.025)
        if (c.tap && !cooldown[i]) {
          dash(a, c, 335)
          cooldown[i] = 1600
        }
        const cap = Math.max(1, Math.hypot(a.vx, a.vy) / 610)
        a.vx /= cap
        a.vy /= cap
        integrate(a)
      })
      collisions(actors, 0.95, 31)
      for (const a of actors) if (!scale || edge(a) > 1) a.alive = false
      return survival(actors)
    },
    bot(i, ms) {
      const a = actors[i],
        enemy = closest(actors, i, phase[i])
      if (!a.alive || !enemy || !rx) return idle()
      if (ms < 560 + 95 * phase[i]) return idle()
      const projected = predict(a, 0.28)
      const danger = edge(projected)
      if (danger > 0.81) return aim(projected, center, danger > 1.18 && !cooldown[i])
      const target = predict(enemy, 0.14)
      target.x += 20 * Math.sin(ms / 430 + phase[i])
      target.y += 15 * Math.cos(ms / 360 + phase[i])
      const gap = dist(a, enemy)
      const strike = !cooldown[i] && gap < 120 + 40 * Math.sin(phase[i]) && edge(a) < 0.74
      return aim(strike ? a : predict(a, 0.1), target, strike)
    },
  }
}

export function bomb({ n, random }: Config): Game<Roster & { holder: number; lock: number }> {
  const actors = ring(n, 180)
  const cooldown = timers(n)
  const pick = (list: number[]) => list[Math.floor(random() * list.length)]
  const fuse = () => 6800 + Math.floor(random() * 241) * 20
  let holder = pick(actors.map((_, i) => i))
  let deadline = fuse()
  let lock = 0
  const phase = actors.map(() => random() * Math.PI * 2)
  return {
    view: () => ({ actors, cooldown, holder, lock }),
    scores: () => actors.map((a) => a.score),
    tick(ms, controls) {
      countdown(cooldown)
      lock = Math.max(0, lock - 20)
      // An expired bomb cannot be passed by a collision on this tick.
      if (ms >= deadline) {
        actors[holder].alive = false
        if (survival(actors)) {
          holder = -1
          return true
        }
        holder = pick(actors.flatMap((a, i) => (a.alive ? [i] : [])))
        deadline = ms + fuse()
        lock = 500
      }
      actors.forEach((a, i) => {
        if (!a.alive) return
        const c = controls[i]
        stride(a, c, holder === i ? 267 : 210, 0.12)
        if (c.tap && !cooldown[i]) {
          dash(a, c, 525)
          cooldown[i] = 1600
        }
        integrate(a)
        walls(a)
      })
      const hits = collisions(actors, 0.52, 74)
        .filter((h) => h.i === holder || h.j === holder)
        .sort((a, b) => a.gap - b.gap)
      actors.forEach(walls)
      if (!lock && hits.length) {
        const tied = hits.filter((h) => Math.abs(h.gap - hits[0].gap) < 1e-6)
        const hit = tied.length > 1 ? tied[Math.floor(random() * tied.length)] : tied[0]
        holder = hit.i === holder ? hit.j : hit.i
        lock = 600
      }
      return false
    },
    bot(i, ms) {
      const a = actors[i],
        enemy = holder === i ? closest(actors, i, phase[i]) : actors[holder]
      if (!a.alive || !enemy) return idle()
      const gap = dist(a, enemy)
      if (holder === i) {
        const lead = clamp(gap / (400 + 60 * Math.cos(phase[i])), 0.05, 0.35)
        const p = predict(enemy, lead)
        p.x = clamp(p.x, 79, 881)
        p.y = clamp(p.y, 69, 531)
        return aim(a, p, !cooldown[i] && !lock && gap < 184 && gap > 53)
      }
      // Sample escape directions. A route along a wall beats a corner with no exit.
      const chase = predict(enemy, 0.25)
      let best = -Infinity,
        goal: Point = center
      for (let k = 0; k < 16; k++) {
        const angle = (k * Math.PI) / 8
        const p = { x: a.x + Math.cos(angle) * 112, y: a.y + Math.sin(angle) * 112 }
        const margin = Math.min(p.x - 79, 881 - p.x, p.y - 69, 531 - p.y)
        const safety =
          dist(p, chase) +
          2.2 * Math.min(margin, 8) -
          0.42 * dist(p, center) +
          18 * Math.sin(angle + phase[i] + ms / 910)
        if (safety > best) {
          goal = p
          best = safety
        }
      }
      return aim(a, goal, gap < 128 && !cooldown[i] && !lock)
    },
  }
}

type Platform = Point & { size: number; warning: boolean }
type Flight = { start: number; from: Point; to: Point }
const pitch = 106
const tileSize = 90
const flightTime = 500
const warningTime = 1840

function tileAt(x: number, y: number) {
  return { x: center.x + x * pitch, y: center.y + y * pitch }
}
function nearestTile(p: Point) {
  return tileAt(Math.round((p.x - center.x) / pitch), Math.round((p.y - center.y) / pitch))
}
function onTile(p: Point, tile: Point) {
  return Math.max(Math.abs(p.x - tile.x), Math.abs(p.y - tile.y)) <= tileSize / 2
}
function landing(a: Point, c: Point) {
  if (Math.hypot(c.x, c.y) < 0.15) return { x: a.x, y: a.y }
  const angle = (Math.round((Math.atan2(c.y, c.x) * 4) / Math.PI) * Math.PI) / 4
  const p = nearestTile(a)
  return { x: p.x + pitch * Math.round(Math.cos(angle)), y: p.y + pitch * Math.round(Math.sin(angle)) }
}
export function lava({ n, random }: Config): Game<Roster & { platforms: Platform[]; jump: number[] }> {
  const starts =
    n === 3
      ? [
          [-3, 2],
          [3, 2],
          [0, -2],
        ]
      : [
          [-3, -2],
          [3, 2],
          [3, -2],
          [-3, 2],
        ]
  const actors = starts.slice(0, n).map(([x, y]) => {
    const p = tileAt(x, y)
    return actor(p.x, p.y)
  })
  const cooldown = timers(n),
    jump = timers(n)
  const flights: (Flight | null)[] = actors.map(() => null)
  // Remove outer layers first so each remaining tile has a path toward the centre.
  const layout = Array.from({ length: 35 }, (_, i) => {
    const x = (i % 7) - 3,
      y = Math.floor(i / 7) - 2
    return { ...tileAt(x, y), priority: Math.max(Math.abs(x) / 3, Math.abs(y) / 2) + random() * 0.15 }
  }).sort((a, b) => b.priority - a.priority)
  const initial: Platform[] = layout.map(({ x, y }) => ({ x, y, size: tileSize, warning: false }))
  // Keep the public array in geometric order, never in the hidden collapse order.
  let platforms = [...initial].sort((a, b) => a.y - b.y || a.x - b.x)
  const nerves = actors.map(() => random())
  return {
    view: () => ({ actors, cooldown, platforms, jump }),
    scores: () => actors.map((a) => a.score),
    tick(ms, controls) {
      countdown(cooldown)
      initial.forEach((tile, i) => {
        const fall = 3200 + 1360 * i
        if (ms === fall - warningTime) tile.warning = true
        if (ms === fall) platforms = platforms.filter((t) => t !== tile)
      })
      actors.forEach((a, i) => {
        if (!a.alive) return
        const c = controls[i]
        if (c.tap && !cooldown[i]) {
          cooldown[i] = 800
          flights[i] = { start: ms, from: { x: a.x, y: a.y }, to: landing(a, c.tapDirection ?? c) }
        }
        const f = flights[i]
        if (f) {
          const t = (ms - f.start) / flightTime
          a.x = f.from.x + (f.to.x - f.from.x) * t
          a.y = f.from.y + (f.to.y - f.from.y) * t
          a.vx = ((f.to.x - f.from.x) * 1000) / flightTime
          a.vy = ((f.to.y - f.from.y) * 1000) / flightTime
          jump[i] = 56 * Math.sin(t * Math.PI)
          if (t >= 1) {
            jump[i] = a.vx = a.vy = 0
            flights[i] = null
          }
        } else {
          stride(a, c, 129, 0.16)
          integrate(a)
        }
      })
      // Preserve impact displacement throughout the flight instead of snapping back.
      const before = actors.map((a) => ({ x: a.x, y: a.y }))
      const contacts = collisions(actors, 0.42, 168, jump)
      // Landing on an occupied tile shoves the grounded player away.
      for (const { i, j } of contacts) {
        const k = flights[i] ? i : j
        const f = flights[k],
          other = k === i ? j : i
        if (!f || flights[other] || ms - f.start <= flightTime / 2) continue
        const victim = actors[other],
          away = aim(actors[k], victim)
        victim.vx += 335 * away.x
        victim.vy += 335 * away.y
      }
      actors.forEach((a, i) => {
        const f = flights[i]
        if (f) {
          for (const p of [f.from, f.to]) {
            p.x += a.x - before[i].x
            p.y += a.y - before[i].y
          }
        } else if (a.alive && !platforms.some((t) => onTile(a, t))) {
          a.alive = false
        }
      })
      return survival(actors)
    },
    bot(i, ms) {
      const a = actors[i]
      if (!a.alive || flights[i]) return idle()
      const current = platforms.find((t) => onTile(a, t))
      if (!current) return idle()
      const urgent = current.warning
      const chance = Math.sin(ms / 520 + 5.3 * nerves[i]) > 0.97
      const next = platforms.filter(
        (t) =>
          t !== current &&
          !t.warning &&
          Math.max(Math.abs(t.x - current.x), Math.abs(t.y - current.y)) <= pitch,
      )
      if (!cooldown[i] && next.length && (urgent || chance)) {
        let target = next[0],
          best = -Infinity
        for (const p of next) {
          const crowded = actors.some((b) => b !== a && b.alive && onTile(b, p))
          const value =
            -dist(p, center) +
            60 * Math.sin((p.x + p.y) * 0.03 + ms / 950 + 9 * nerves[i]) +
            (crowded ? 95 * Math.cos(ms / 425 + 10 * nerves[i]) : 0)
          if (value > best) {
            target = p
            best = value
          }
        }
        return aim(current, target, true)
      }
      if (!cooldown[i] && !next.length && chance) return { ...idle(), held: true }
      const enemy = closest(actors, i, 6.28 * nerves[i])
      if (enemy && dist(a, enemy) < 52 && onTile(enemy, current) && dist(a, current) < 20) {
        return aim(a, enemy)
      }
      return dist(a, current) > 10 ? aim(a, current) : idle()
    },
  }
}

type Goal = Point & { side: keyof typeof bounds; width: number; owner: number }
type Ball = Point & { vx: number; vy: number }
type FootballScene = Roster & {
  goals: Goal[]
  ball: Ball
  lastTouch: number
  restart: number
  teams: boolean
}
const ballRadius = 12

export function football({ n, random, mode }: Config): Game<FootballScene> {
  const teams = mode === 'teams' && n === 4
  const team = (i: number) => (teams ? i % 2 : i)
  const allGoals: Goal[] = [
    { x: 60, y: 300, side: 'left', owner: 0, width: 184 },
    { x: 900, y: 300, side: 'right', owner: 1, width: 184 },
    { x: 480, y: 50, side: 'top', owner: 2, width: 224 },
    { x: 480, y: 550, side: 'bottom', owner: 3, width: 224 },
  ]
  const goals = allGoals.slice(0, teams ? 2 : n)
  const ball: Ball = { ...center, vx: 0, vy: 0 }
  const actors = Array.from({ length: n }, () => actor(0, 0))
  const cooldown = timers(n)
  let lastTouch = -1,
    restart = 0,
    lastShot = -1,
    lastShotAt = -1000
  let previousTouch = -1
  const aimOffset = actors.map(() => random() * 6.28)
  let serve = 0
  function kickoff() {
    serve = random() * 2 * Math.PI
    actors.forEach((a, i) => {
      const g = goals[team(i)],
        inward = aim(g, center)
      a.x = center.x - inward.x * 178
      a.y = center.y - inward.y * 178 + (teams ? (i < 2 ? -94 : 94) : 0)
      a.vx = a.vy = cooldown[i] = 0
    })
    Object.assign(ball, center, { vx: 42 * Math.cos(serve), vy: 42 * Math.sin(serve) })
    lastShot = lastTouch = previousTouch = -1
  }
  kickoff()
  function target(i: number) {
    const priority = (g: Goal) => dist(g, ball) + 0.001 * Math.cos(serve + g.owner * 1.57)
    return goals.filter((g) => g.owner !== team(i)).sort((a, b) => priority(a) - priority(b))[0]
  }
  function touch(i: number) {
    if (i !== lastTouch) {
      previousTouch = lastTouch
      lastTouch = i
    }
  }
  function score(goal: Goal) {
    if (teams) {
      actors.forEach((a, i) => {
        if (team(i) !== goal.owner) a.score++
      })
    } else {
      actors[goal.owner].score--
      const scorer = lastTouch === goal.owner ? previousTouch : lastTouch
      if (scorer !== -1 && scorer !== goal.owner) actors[scorer].score++
    }
    restart = 1000
    ball.vx = ball.vy = 0
  }
  function boundary() {
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      const horizontal = side === 'top' || side === 'bottom'
      const axis = horizontal ? 'y' : 'x'
      const across = horizontal ? 'x' : 'y'
      const speed = horizontal ? 'vy' : 'vx'
      const inward = side === 'left' || side === 'top' ? 1 : -1
      const gap = inward * (ball[axis] - bounds[side])
      if (gap > ballRadius) continue
      const goal = goals.find((g) => g.side === side)
      if (goal && Math.abs(ball[across] - goal[across]) <= goal.width / 2 - ballRadius) {
        if (gap <= 0) {
          ball[axis] = bounds[side]
          score(goal)
          return
        }
      } else {
        ball[axis] = bounds[side] + inward * ballRadius
        ball[speed] = inward * Math.abs(ball[speed]) * 0.84
      }
    }
  }
  function strikes(ms: number, controls: Control[]) {
    let count = 0,
      sx = 0,
      sy = 0,
      nearest = Infinity,
      kicker = -1
    actors.forEach((a, i) => {
      const c = controls[i]
      if (!c.tap || cooldown[i]) return
      cooldown[i] = 440
      const d = dist(a, ball)
      if (d > 68) return
      const dir = Math.hypot(c.x, c.y) < 0.1 ? aim(ball, target(i)) : aim({ x: 0, y: 0 }, c)
      sx += dir.x
      sy += dir.y
      count++
      if (d < nearest - 1e-6) {
        nearest = d
        kicker = i
      } else if (Math.abs(d - nearest) < 1e-6) kicker = -1
    })
    if (!count) return false
    ball.vx = (680 * sx) / count
    ball.vy = (680 * sy) / count
    touch(kicker)
    lastShot = kicker
    lastShotAt = ms
    return true
  }
  function dribble(ms: number) {
    let dx = 0,
      dy = 0,
      dvx = 0,
      dvy = 0,
      nearest = Infinity,
      player = -1
    actors.forEach((a, i) => {
      const gap = dist(a, ball)
      if (gap > radius + ballRadius || (i === lastShot && ms - lastShotAt < 120)) return
      const normal = gap === 0 ? aim(a, target(i)) : aim(a, ball)
      const closing = (a.vx - ball.vx) * normal.x + (a.vy - ball.vy) * normal.y
      const push = radius + ballRadius - gap
      dx += normal.x * push
      dy += normal.y * push
      if (closing > 0) {
        dvx += 1.49 * normal.x * closing
        dvy += 1.49 * normal.y * closing
      }
      if (gap < nearest - 1e-6) {
        nearest = gap
        player = i
      } else if (Math.abs(gap - nearest) < 1e-6) player = -1
    })
    if (!Number.isFinite(nearest)) return
    touch(player)
    ball.x += dx
    ball.y += dy
    ball.vx += dvx
    ball.vy += dvy
    const cap = Math.max(1, Math.hypot(ball.vx, ball.vy) / 720)
    ball.vx /= cap
    ball.vy /= cap
  }
  return {
    view: () => ({ actors, cooldown, goals, ball, lastTouch, restart, teams }),
    scores: () => actors.map((a) => a.score),
    tick(ms, controls) {
      if (restart) {
        restart -= 20
        if (!restart) kickoff()
        return ms >= 60000
      }
      countdown(cooldown)
      actors.forEach((a, i) => {
        stride(a, controls[i], 239, 0.27)
        integrate(a)
        walls(a)
      })
      collisions(actors, 0.25, 0)
      actors.forEach(walls)
      const kicked = strikes(ms, controls)
      ball.x += ball.vx * dt
      ball.y += ball.vy * dt
      ball.vx *= 0.986
      ball.vy *= 0.986
      if (!kicked) dribble(ms)
      boundary()
      return ms >= 60000
    },
    bot(i, ms) {
      if (restart) return idle()
      const a = actors[i],
        gap = dist(a, ball),
        phase = aimOffset[i]
      const own = goals[team(i)]
      if (gap < 45 + 13 * Math.cos(phase) && !cooldown[i]) {
        const priority = (g: Goal) =>
          dist(g, ball) - actors[g.owner].score * 85 + 160 * Math.sin(ms / 740 + phase + g.owner * 1.57)
        const g = goals.filter((g) => g.owner !== team(i)).sort((a, b) => priority(a) - priority(b))[0]
        const offset = 110 * Math.sin(ms / 490 + phase)
        const x = g.x + (g.y === 300 ? 0 : offset)
        const y = g.y + (g.x === 480 ? 0 : offset)
        return aim(ball, { x, y }, true)
      }
      if (teams && gap > 90 && dist(actors[(i + 2) % 4], ball) + 15 < gap) {
        const guard = { x: own.x + (ball.x - own.x) * 0.32, y: own.y + (ball.y - own.y) * 0.42 }
        return dist(a, guard) < 12 ? idle() : aim(a, guard)
      }
      const lead = clamp(gap / 1200, 0.04, 0.18)
      const lateral = 30 * Math.cos(phase + ms / 620)
      const p = { x: ball.x + ball.vx * lead + lateral, y: ball.y + ball.vy * lead + lateral }
      return aim(a, gap < 88 ? ball : p)
    },
  }
}
