import test from 'node:test'
import assert from 'node:assert/strict'
import { canvasScale, controlSender, framePainter } from './arena-performance.ts'

const zero = { x: 0, y: 0, held: false }
const east = { ...zero, x: 1 }
const west = { ...zero, x: -1 }
const north = { ...zero, y: -1 }

function fakeClock() {
  let now = 0, next = 0
  const queue = new Map<number, { cb: () => void; at: number }>()
  return {
    now: () => now,
    schedule(cb: () => void, ms: number) {
      queue.set(++next, { cb, at: now + ms })
      return next
    },
    cancel(id: number) { queue.delete(id) },
    to(end: number) {
      while (true) {
        const first = [...queue.entries()].sort((a, b) => a[1].at - b[1].at)[0]
        if (!first || first[1].at > end) break
        const [id, { cb, at }] = first
        queue.delete(id)
        now = at
        cb()
      }
      now = end
    },
  }
}

test('first meaningful movement is sent at once; sustained moves coalesce to the latest every 34ms', () => {
  const clock = fakeClock()
  const sent: { at: number; move: typeof zero }[] = []
  const input = controlSender(move => sent.push({ at: clock.now(), move }), clock)
  input.update(zero, true)
  clock.to(10)
  input.update(east)
  clock.to(16)
  input.update(west)
  clock.to(24)
  input.update(north)
  clock.to(43)
  assert.deepEqual(sent, [{ at: 10, move: east }])
  clock.to(44)
  assert.deepEqual(sent, [{ at: 10, move: east }, { at: 44, move: north }])
})

test('button and neutral edges send immediately and never replay a pending direction', () => {
  const clock = fakeClock()
  const sent: typeof zero[] = []
  const input = controlSender(move => sent.push(move), clock)
  input.update(east)
  clock.to(1)
  input.update(west)
  const press = { ...west, held: true }
  input.update(press, true)
  input.update(west, true)
  input.update(zero, true)
  clock.to(100)
  assert.deepEqual(sent, [east, press, west, zero])
  input.update(east)
  input.update(west)
  input.destroy()
  clock.to(200)
  assert.deepEqual(sent, [east, press, west, zero, east])
})

test('one paint per animation frame uses latest distinct world state', () => {
  const clock = fakeClock()
  const drawn: number[] = []
  const painter = framePainter<{ ms: number }>(f => drawn.push(f.ms), cb => clock.schedule(cb, 16), clock.cancel)
  painter.update({ ms: 20 })
  painter.update({ ms: 20 }) // control acknowledgment; same world frame
  painter.update({ ms: 40 })
  clock.to(16)
  painter.update({ ms: 40 })
  painter.update({ ms: 20 }) // stale update
  clock.to(32)
  assert.deepEqual(drawn, [40])
  painter.invalidate() // repaint same frame after viewport resize
  clock.to(48)
  assert.deepEqual(drawn, [40, 40])
  painter.update({ ms: 60 })
  painter.destroy()
  clock.to(64)
  assert.deepEqual(drawn, [40, 40])
})

test('Canvas backing resolution uses viewport size and caps pixel cost', () => {
  assert.equal(canvasScale(320, 200, 3), 1)
  assert.equal(canvasScale(320, 126, 3), 0.63)
  assert.equal(canvasScale(960, 600, 4), 1.5)
})
