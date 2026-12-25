import { actor, clamp, dt } from './model.ts'
import type { Actor, Control, Point } from './model.ts'

export type Runner = Actor & { cd: number; boost: number }

export function runner(p: Point): Runner {
  return { ...actor(p.x, p.y), cd: 0, boost: 0 }
}

// All four games have the same dash. No re-trigger while the button is held.
export function dash(a: Runner, c: Control, blocked = false): number {
  a.boost = Math.max(a.boost - 20, 0)
  a.cd = Math.max(a.cd - 20, 0)
  if (blocked) {
    a.boost = 0
    return 0
  }
  if (c.tap && !a.cd && (c.x || c.y)) {
    a.cd = 2400
    a.boost = 220
  }
  return a.boost ? 1.8 : 1
}

export function travel(a: Runner, c: Control, speed: number, radius: number, response = 1) {
  a.vx += (c.x * speed - a.vx) * response
  a.vy += (c.y * speed - a.vy) * response
  a.x = clamp(a.x + dt * a.vx, radius, 960 - radius)
  a.y = clamp(a.y + dt * a.vy, radius, 600 - radius)
}
