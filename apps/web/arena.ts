import { render } from '../../tusa/demo/render.ts'
import { palette } from '../../tusa/demo/draw.ts'
import type { State } from '../../tusa/packages/games/src/index.ts'
import type { Control, Room } from '../../packages/shared/index.ts'
import { el } from './ui.ts'
import { createOneButtonArena } from './one-button.ts'
import { createOnlineArcade, isArcadeGame } from './online-arcade.ts'
import { oneButtonScene } from './one-button-model.ts'
import { canvasScale, controlSender, framePainter, joystickVector } from './arena-performance.ts'

type Playing = Extract<Room, { phase: 'playing' }>
export function createArena(initial: Playing, self: string, send: (command: Control) => void) {
  const arena = initial.arena!
  const game = initial.game
  if (isArcadeGame(game)) return createOnlineArcade(initial, game, self, send)
  if (oneButtonScene(arena.scene)) return createOneButtonArena(initial, self, send)
  const canvas = el('canvas', 'field')
  canvas.setAttribute('aria-label', initial.title)
  const scores = el('div', 'score-strip')
  const numbers = arena.seats.map((id, i) => {
    const number = el('strong')
    const seat = initial.game === 'football' && arena.seats.length === 4 ? i % 2 : i
    const name = id === self ? 'Вы' : initial.players.find(p => p.id === id)!.name
    const item = el('div', 'seat', el('b', '', String(i + 1)), el('span', '', name), number)
    item.style.setProperty('--seat', palette[seat]!)
    item.classList.toggle('mine', id === self)
    scores.append(item)
    return number
  })
  const thumb = el('span', 'stick-thumb')
  const pad = el('div', 'stick', thumb)
  pad.setAttribute('aria-label', 'Джойстик')
  pad.hidden = !arena.directions
  const action = el('button', 'primary action', arena.action)
  const controls = el('div', 'arena-controls', pad, action)
  const node = el('div', 'arena', scores, canvas, el('p', 'hint', initial.rules), controls)
  node.dataset.game = initial.game
  const handlers = new AbortController()
  const opts = { signal: handlers.signal }
  let x = 0, y = 0, held = false
  let finger: number | undefined, buttonFinger: number | undefined
  const keys = new Set<string>()
  const control = controlSender(send)
  function direction(dx: number, dy: number, immediate: boolean) {
    const length = Math.max(1, Math.hypot(dx, dy))
    x = Math.round(dx / length * 100) / 100
    y = Math.round(dy / length * 100) / 100
    thumb.style.transform = `translate(${x * 65}%, ${y * 65}%)`
    control.update({ x, y, held }, immediate)
  }
  function point(event: PointerEvent, immediate: boolean) {
    if (event.pointerId !== finger) return
    const rect = pad.getBoundingClientRect()
    const { x, y } = joystickVector(
      event.clientX - rect.left - rect.width / 2,
      event.clientY - rect.top - rect.height / 2,
      rect.width, rect.height,
    )
    direction(x, y, immediate)
  }
  function hold(value: boolean) {
    held = value
    action.classList.toggle('held', held)
    control.update({ x, y, held }, true)
  }
  pad.onpointerdown = event => {
    if (finger !== undefined) return
    finger = event.pointerId
    pad.setPointerCapture(finger)
    point(event, true)
  }
  pad.onpointermove = event => point(event, false)
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = event => {
    if (event.pointerId !== finger) return
    finger = undefined
    direction(0, 0, true)
  }
  action.onpointerdown = event => {
    if (buttonFinger !== undefined) return
    buttonFinger = event.pointerId
    action.setPointerCapture(buttonFinger)
    hold(true)
  }
  action.onpointerup = action.onpointercancel = action.onlostpointercapture = event => {
    if (event.pointerId !== buttonFinger) return
    buttonFinger = undefined
    hold(false)
  }
  controls.oncontextmenu = event => event.preventDefault()
  function keyboard(e: KeyboardEvent) {
    if (node.inert || node.closest('[inert]') || document.querySelector('dialog[open]')) return
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const key = e.code
    if (key === 'Space') {
      e.preventDefault()
      if (!e.repeat) hold(e.type === 'keydown')
      return
    }
    if (!arena.directions || !['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)) return
    e.preventDefault()
    if (e.repeat) return
    if (e.type === 'keydown') keys.add(key)
    else keys.delete(key)
    const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    direction(down('KeyD','ArrowRight') - down('KeyA','ArrowLeft'),
      down('KeyS','ArrowDown') - down('KeyW','ArrowUp'), true)
  }
  function release() {
    keys.clear()
    buttonFinger = finger = undefined
    held = false
    action.classList.remove('held')
    direction(0, 0, true)
  }
  window.addEventListener('keydown', keyboard, opts)
  window.addEventListener('keyup', keyboard, opts)
  window.addEventListener('blur', release, opts)
  document.addEventListener('visibilitychange', release, opts)
  let scale = 1.5
  const painter = framePainter<typeof arena>(frame => {
    render(canvas, { id: game, ms: frame.ms, done: false, scores: frame.scores,
      scene: frame.scene as State<typeof game> }, scale)
    frame.scores.forEach((value, i) => {
      const field = numbers[i]!
      if (field.textContent !== String(value)) field.textContent = String(value)
    })
  })
  const resize = new ResizeObserver(entries => {
    const rect = entries[0]?.contentRect
    if (!rect || !rect.width || !rect.height) return
    const next = canvasScale(rect.width, rect.height, window.devicePixelRatio || 1)
    if (Math.abs(next - scale) < 0.02) return
    scale = next
    painter.invalidate()
  })
  resize.observe(canvas)
  return {
    node, update(room: Playing) { painter.update(room.arena!) }, release,
    destroy() { resize.disconnect(); painter.destroy(); control.destroy(); handlers.abort() },
  }
}
