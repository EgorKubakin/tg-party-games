import { aim, clamp } from './model.ts'
import type { Config, Game } from './model.ts'
import { dash, runner, travel } from './motion.ts'
import type { Runner } from './motion.ts'

export { gold, space } from './collect.ts'
export { maze } from './maze.ts'

export type Paint = {
  actors: Runner[]
  cells: number[]
  cols: number
  rows: number
  size: number
}

export function paint({ n, random }: Config): Game<Paint> {
  const size = 40,
    cols = 24,
    rows = 15
  const cells = new Array<number>(rows * cols).fill(-1)
  const starts =
    n === 3
      ? [
          [2, 7],
          [19, 2],
          [19, 12],
        ]
      : n === 4
        ? [
            [2, 2],
            [21, 12],
            [21, 2],
            [2, 12],
          ]
        : [
            [2, 7],
            [21, 7],
          ]
  const actors = starts.map(([x, y]) => runner({ x: (x + 0.5) * size, y: (y + 0.5) * size }))
  const phases = actors.map(() => random() * Math.PI * 2)
  const visited = actors.map(() => new Array<number>(cells.length).fill(-10_000))
  const directions = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]

  return {
    tick(ms, controls) {
      const tiles = actors.map((a, i) => {
        const c = controls[i]
        travel(a, c, 185 * dash(a, c), 15)
        return Math.floor(a.y / size) * cols + Math.floor(a.x / size)
      })
      // Only a sole occupant can claim a tile. A tie preserves its old owner.
      for (let i = 0; i < n; i++) {
        const tile = tiles[i]
        visited[i][tile] = ms
        if (tiles.indexOf(tile) !== tiles.lastIndexOf(tile) || cells[tile] === i) continue
        if (cells[tile] !== -1) actors[cells[tile]].score--
        cells[tile] = i
        actors[i].score++
      }
      return ms >= 45_000
    },
    scores: () => actors.map((a) => a.score),
    view: () => ({ actors, cells, cols, rows, size }),
    bot(i, ms) {
      const a = actors[i]
      const x = Math.floor(a.x / size),
        y = Math.floor(a.y / size)
      const center = { x: (x + 0.5) * size, y: (y + 0.5) * size }
      // Finish the current step before turning. Prefer long, unclaimed strips.
      if ((center.x - a.x) * a.vx + (center.y - a.y) * a.vy > 900) return aim(a, center)
      let best = -Infinity,
        tx = x,
        ty = y
      for (const [dx, dy] of directions) {
        let value = 0.4 * Math.sin(phases[i] + dx * 2 + dy * 4 + ms / 1350)
        value += clamp((dx * a.vx + dy * a.vy) / 250, -1, 1)
        for (let k = 1; k <= 6; k++) {
          const u = x + dx * k,
            v = y + dy * k
          if (u < 0 || u >= cols || v < 0 || v >= rows) {
            if (k === 1) value = -Infinity
            break
          }
          const index = v * cols + u
          const owner = cells[index]
          // Avoid chasing an opponent in circles over the same narrow strip.
          const recent = ms - visited[i][index] < 9000
          value += (owner === i ? -1 : recent ? 0 : owner === -1 ? 1 : 1.2) / k
        }
        if (value > best) {
          best = value
          tx = x + dx
          ty = y + dy
        }
      }
      return aim(a, { x: (tx + 0.5) * size, y: (ty + 0.5) * size }, !a.cd && best > 2.4)
    },
  }
}
