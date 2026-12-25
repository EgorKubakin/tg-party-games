import type { Control } from '../../packages/shared/index.ts'

const zero: Control = { x: 0, y: 0, held: false }
const MOVE_MS = 34 // Up to 29.5 moves/s; leave headroom for button edges and pings.
const same = (a: Control, b: Control) => a.x === b.x && a.y === b.y && a.held === b.held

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
  let sent = zero, latest = zero, sentAt = -Infinity
  let timer: number | undefined
  function cancel() {
    if (timer !== undefined) clock.cancel(timer)
    timer = undefined
  }
  function flush() {
    cancel()
    if (same(latest, sent)) return
    sent = latest
    sentAt = clock.now()
    send(latest)
  }
  return {
    update(input: Control, immediate = false) {
      latest = input
      if (same(latest, sent)) return cancel()
      const delay = sentAt + MOVE_MS - clock.now()
      if (immediate || delay <= 0) flush()
      else timer ??= clock.schedule(flush, delay)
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
