import test from 'node:test'
import assert from 'node:assert/strict'
import { canvasScale, controlSender, framePainter, joystickVector } from './arena-performance.ts'

const zero = { x: 0, y: 0, held: false }
const east = { ...zero, x: 1 }
const west = { ...zero, x: -1 }
const smallUp = { ...zero, x: .94, y: -.34 }
const smallDown = { ...zero, x: .92, y: .39 }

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
  input.update(smallUp)
  clock.to(24)
  input.update(smallDown)
  clock.to(43)
  assert.deepEqual(sent, [{ at: 10, move: east }])
  clock.to(44)
  assert.deepEqual(sent, [{ at: 10, move: east }, { at: 44, move: smallDown }])
})

test('a substantial reversal arrives early, then sharp turns return to the rate budget', () => {
  const clock = fakeClock()
  const sent: { at: number; move: typeof zero }[] = []
  const input = controlSender(move => sent.push({ at: clock.now(), move }), clock)
  input.update(east)
  clock.to(4)
  input.update(west)
  clock.to(11)
  assert.deepEqual(sent, [{ at: 0, move: east }])
  clock.to(12)
  assert.deepEqual(sent.at(-1), { at: 12, move: west })
  clock.to(15)
  input.update(east)
  clock.to(45)
  assert.equal(sent.length, 2)
  clock.to(46)
  assert.deepEqual(sent.at(-1), { at: 46, move: east })
})

test('drag jitter does not use a fast turn and release cancels pending turns', () => {
  const clock = fakeClock()
  const sent: { at: number; move: typeof zero }[] = []
  const input = controlSender(move => sent.push({ at: clock.now(), move }), clock)
  input.update(east)
  clock.to(2)
  input.update(west)
  clock.to(6)
  input.update({ ...zero, x: -.2 })
  clock.to(12)
  assert.equal(sent.length, 1)
  input.update(west)
  assert.deepEqual(sent.at(-1), { at: 12, move: west })
  clock.to(13)
  input.update(east)
  input.update(zero, true)
  clock.to(100)
  assert.deepEqual(sent, [{ at: 0, move: east }, { at: 12, move: west }, { at: 13, move: zero }])
})

test('continuous turns cannot overwhelm the movement budget', () => {
  const clock = fakeClock()
  const sends: number[] = []
  const input = controlSender(() => sends.push(clock.now()), clock)
  for (let ms = 0; ms < 5000; ms += 5) {
    clock.to(ms)
    input.update(ms % 10 === 0 ? east : west)
  }
  clock.to(5100)
  assert.ok(sends.length > 100)
  for (const at of sends) assert.ok(sends.filter(t => t >= at && t < at + 1000).length <= 36)
})

test('touch response is quiet near neutral and reaches full speed without a diagonal boost', () => {
  assert.deepEqual(joystickVector(3, 0, 100, 100), { x: 0, y: 0 })
  const edge = joystickVector(3.4, 0, 100, 100)
  assert.ok(edge.x > 0 && edge.x < .03)
  const middle = joystickVector(12, 0, 100, 100)
  assert.ok(middle.x > 12 / 32 && middle.x < 1)
  assert.ok(Math.abs(joystickVector(28, 0, 100, 100).x - 1) < 1e-8)
  assert.deepEqual(joystickVector(-24, 0, 80, 80), { x: -1, y: 0 })
  const diagonal = joystickVector(25, 25, 100, 100)
  assert.ok(Math.abs(diagonal.x - diagonal.y) < 1e-8)
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-8)
  assert.deepEqual(joystickVector(0, 0, 0, 0), { x: 0, y: 0 })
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
