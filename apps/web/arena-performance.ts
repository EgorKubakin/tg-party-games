import type { Control } from '../../packages/shared/index.ts'

const zero: Control = { x: 0, y: 0, held: false }
const MOVE_MS = 34
const TURN_MS = 12
// Reserve a rare early send for deliberate turns without flooding the 40/s server budget.
const TURN_COOLDOWN_MS = 150
const JOYSTICK_RADIUS = 0.28
const JOYSTICK_DEADZONE = 0.12
const same = (a: Control, b: Control) => a.x === b.x && a.y === b.y && a.held === b.held

/** Map the touch displacement smoothly from neutral to full speed, independent of pad size. */
export function joystickVector(dx: number, dy: number, width: number, height: number) {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 }
  const x = dx / (width * JOYSTICK_RADIUS), y = dy / (height * JOYSTICK_RADIUS)
  const length = Math.hypot(x, y)
  if (length <= JOYSTICK_DEADZONE) return { x: 0, y: 0 }
  const travel = Math.min(1, (length - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE))
  const speed = travel * (1 + 0.6 * (1 - travel))
  return { x: x / length * speed, y: y / length * speed }
}

function sharpTurn(a: Control, b: Control) {
  const from = Math.hypot(a.x, a.y), to = Math.hypot(b.x, b.y)
  // Ignore jitter near neutral and preserve small steering adjustments.
  return from >= 0.32 && to >= 0.32 && a.x * b.x + a.y * b.y <= 0.25 * from * to
}

type Clock = {
  now(): number
  schedule(cb: () => void, ms: number): number
  cancel(id: number): void
}
const systemClock: Clock = {
  now: () => performance.now(), schedule: (cb, ms) => window.setTimeout(cb, ms),
  cancel: id => window.clearTimeout(id),
}

export function controlSender(send: (input: Control) => void, clock = systemClock) {
  let sent = zero, latest = zero, sentAt = -Infinity, turnedAt = -Infinity
  let timer: number | undefined, deadline: number | undefined
  function cancel() {
    if (timer !== undefined) clock.cancel(timer)
    timer = deadline = undefined
  }
  function flush(early = false) {
    cancel()
    if (same(latest, sent)) return
    sent = latest
    sentAt = clock.now()
    if (early) turnedAt = sentAt
    send(latest)
  }
  function queue() {
    if (same(latest, sent)) return cancel()
    const normalAt = sentAt + MOVE_MS
    const turnAt = sharpTurn(sent, latest) ? Math.max(sentAt + TURN_MS, turnedAt + TURN_COOLDOWN_MS) : Infinity
    const at = Math.min(normalAt, turnAt)
    const delay = at - clock.now()
    if (delay <= 0) return flush(turnAt < normalAt)
    if (deadline === at) return
    cancel()
    deadline = at
    timer = clock.schedule(() => {
      timer = deadline = undefined
      queue()
    }, Math.ceil(delay))
  }
  return {
    update(input: Control, immediate = false) {
      latest = input
      if (immediate) flush()
      else queue()
    },
    destroy: cancel,
  }
}

export function framePainter<T extends { ms: number }>(
  draw: (frame: T) => void,
  request: (paint: () => void) => number = requestAnimationFrame,
  cancel: (id: number) => void = cancelAnimationFrame,
) {
  let latest: T | undefined
  let painted: number | undefined, handle: number | undefined
  function queue() {
    if (handle !== undefined || !latest || latest.ms === painted) return
    handle = request(() => {
      handle = undefined
      if (!latest || latest.ms === painted) return
      painted = latest.ms
      draw(latest)
    })
  }
  return {
    update(frame: T) {
      if (latest && frame.ms < latest.ms) return
      latest = frame
      queue()
    },
    invalidate() { painted = undefined; queue() },
    destroy() {
      if (handle !== undefined) cancel(handle)
      handle = undefined
      latest = undefined
    },
  }
}

export function canvasScale(width: number, height: number, pixelRatio: number) {
  // The field is object-fit: contain; use the constrained axis, not the box's other side.
  return Math.min(1.5, Math.max(0.25, Math.min(width / 960, height / 600) * pixelRatio))
}
