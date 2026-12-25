import { aim, dist, dt, idle } from './model.ts'
import type { Config, Game, Point } from './model.ts'
import { dash, runner } from './motion.ts'
import type { Runner } from './motion.ts'

type Wall = {
  x1: number
  y1: number
  x2: number
  y2: number
  door: boolean
  open: boolean
}
export type Maze = {
  actors: Runner[]
  walls: Wall[]
  goal: Point
  cols: number
  rows: number
  size: number
  left: number
  top: number
  swapIn: number
}
const cols = 19,
  rows = 11,
  size = 48,
  left = 24,
  top = 36
const goalIndex = (cols * rows - 1) / 2
const center = (i: number) => ({
  x: left + ((i % cols) + 0.5) * size,
  y: top + (Math.floor(i / cols) + 0.5) * size,
})
const period = 3200

// Fold both axes onto a single 10 × 6 quadrant, including the shared central row
// and column. Every corner then has the same number of steps to the centre.
function quadrant(i: number) {
  const x = i % cols,
    y = Math.floor(i / cols)
  return Math.min(x, cols - 1 - x) + 10 * Math.min(y, rows - 1 - y)
}
function key(a: number, b: number) {
  return Math.min(a, b) * 60 + Math.max(a, b)
}
function layout(random: Config['random']) {
  const passages = new Set<number>()
  const visited = new Set([0])
  const stack = [0]
  while (stack.length) {
    const cell = stack[stack.length - 1]
    const exits = [cell - 1, cell + 1, cell - 10, cell + 10].filter(
      (j) => j >= 0 && j < 60 && Math.abs((j % 10) - (cell % 10)) <= 1 && !visited.has(j),
    )
    if (exits.length === 0) {
      stack.pop()
      continue
    }
    const next = exits[Math.floor(random() * exits.length)]
    passages.add(key(cell, next))
    visited.add(next)
    stack.push(next)
  }
  // Doors add shortcuts to a permanent spanning tree. A swap cannot seal off
  // a room or force somebody to wait for the next cycle to finish the game.
  const potential: number[] = []
  for (let i = 0; i < 60; i++) {
    if (i % 10 < 9 && !passages.has(key(i, i + 1))) potential.push(key(i, i + 1))
    if (i < 50 && !passages.has(key(i, i + 10))) potential.push(key(i, i + 10))
  }
  const doors = new Map<number, number>()
  for (let k = 0; k < 8; k++) {
    const index = Math.floor(random() * potential.length)
    doors.set(potential.splice(index, 1)[0], k % 2)
  }

  const walls: Wall[] = []
  const gates: { wall: Wall; phase: number }[] = []
  const edges = Array.from({ length: cols * rows }, () => [] as { to: number; wall?: Wall }[])
  function edge(i: number, j: number | null, x: number, y: number, dx: number, dy: number) {
    const id = j === null ? -1 : key(quadrant(i), quadrant(j))
    const phase = doors.get(id)
    let wall: Wall | undefined
    if (!passages.has(id)) {
      wall = { x1: x, y1: y, x2: x + dx, y2: y + dy, door: phase !== undefined, open: false }
      walls.push(wall)
      if (phase === undefined) return
      gates.push({ wall, phase })
    }
    if (j !== null) {
      edges[i].push({ to: j, wall })
      edges[j].push({ to: i, wall })
    }
  }
  for (let i = 0; i < cols * rows; i++) {
    const col = i % cols,
      row = Math.floor(i / cols)
    const x = left + col * size,
      y = top + row * size
    if (!col) edge(i, null, x, y, 0, size)
    if (!row) edge(i, null, x, y, size, 0)
    edge(i, col < cols - 1 ? i + 1 : null, x + size, y, 0, size)
    edge(i, row < rows - 1 ? i + cols : null, x, y + size, size, 0)
  }
  const distances = new Array<number>(cols * rows)
  const exits: number[][] = []
  function setPhase(phase: number | null) {
    for (const g of gates) g.wall.open = g.phase === phase
    edges.forEach((list, i) => {
      exits[i] = list.filter((e) => !e.wall || e.wall.open).map((e) => e.to)
    })
    distances.fill(Infinity)
    distances[goalIndex] = 0
    const queue = [goalIndex]
    for (let k = 0; k < queue.length; k++) {
      const current = queue[k]
      for (const j of exits[current]) {
        if (distances[j] !== Infinity) continue
        distances[j] = distances[current] + 1
        queue.push(j)
      }
    }
  }
  // With every door closed, each room still has a route to the goal. Save a
  // permanent next step that strictly reduces the length of that route.
  setPhase(null)
  const permanent = exits.map((list, i) => list.find((j) => distances[j] < distances[i]))
  setPhase(0)
  return { walls, exits, distances, permanent, setPhase }
}

export function maze({ n, random }: Config): Game<Maze> {
  const board = layout(random)
  const goal = center(goalIndex)
  const cells = [0, cols * rows - 1, cols - 1, cols * (rows - 1)].slice(0, n)
  const targets = cells.slice()
  const actors = cells.map((cell) => runner(center(cell)))
  const pace = actors.map(() => 480 + Math.floor(random() * 8) * 20)
  // A separate seeded reading delay keeps equal-paced bots from moving in lockstep.
  const firstStep = actors.map(() => 280 + Math.floor(random() * 28) * 20)
  let swapIn = period

  return {
    tick(ms, controls) {
      if (ms % period === 0) board.setPhase((ms / period) % 2)
      swapIn = period - (ms % period)
      actors.forEach((a, i) => {
        const c = controls[i]
        const scale = dash(a, c)
        const cell = cells[i]
        if (targets[i] === cell) {
          a.vx = 0
          a.vy = 0
          // At a junction, choose the legal exit most closely aligned with the stick.
          let best = 0.25
          for (const j of board.exits[cell]) {
            const b = center(j)
            const weight = ((b.x - a.x) * c.x + (b.y - a.y) * c.y) / size
            if (weight > best) {
              best = weight
              targets[i] = j
            }
          }
        }
        // Once a crossing has started it completes, even if a door closes behind us.
        if (targets[i] === cell) return
        const destination = center(targets[i])
        const v = aim(a, destination),
          speed = 186 * scale
        a.vx = v.x * speed
        a.vy = v.y * speed
        if (dist(a, destination) <= speed * dt) {
          a.x = destination.x
          a.y = destination.y
          cells[i] = targets[i]
          if (targets[i] === goalIndex) a.score = 1
        } else {
          a.x += a.vx * dt
          a.y += a.vy * dt
        }
      })
      return actors.some((a) => a.score === 1)
    },
    scores: () => actors.map((a) => a.score),
    view: () => ({ actors, walls: board.walls, goal, cols, rows, size, left, top, swapIn }),
    bot(i, ms) {
      // A bot pauses between steps to read the route, but never sees future door states.
      if (ms < firstStep[i] || (ms - firstStep[i]) % pace[i] !== 0 || targets[i] !== cells[i]) return idle()
      const current = cells[i]
      // Replanning at every door swap can oscillate between two shortcuts.
      // After five swaps, commit to the fixed, always-passable path.
      const next =
        ms >= 5 * period
          ? board.permanent[current]
          : board.exits[current].find((j) => board.distances[j] < board.distances[current])
      return next === undefined ? idle() : aim(actors[i], center(next), !actors[i].cd)
    },
  }
}
