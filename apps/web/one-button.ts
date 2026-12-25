import type { Control, Room } from '../../packages/shared/index.ts'
import { palette } from '../../tusa/demo/draw.ts'
import { canvasScale, framePainter } from './arena-performance.ts'
import { drawVisualA } from './visual-games-a.ts'
import { drawVisualB } from './visual-games-b.ts'
import { oneButtonInput, oneButtonScene } from './one-button-model.ts'
import { el } from './ui.ts'

type Playing = Extract<Room, { phase: 'playing' }>

const set = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value
}
const attr = (node: HTMLElement, name: string, value: string) => {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value)
}
const unitStyle = (node: HTMLElement, name: string, value: number) => {
  const size = value + '%'
  if (node.style.getPropertyValue(name) !== size) node.style.setProperty(name, size)
}
const fieldWidth = 960, fieldHeight = 600

function touchPulse() {
  // Native Telegram feedback is optional, and does not affect the action.
  type Feedback = { isVersionAtLeast?(v: string): boolean; HapticFeedback?: { impactOccurred?(style: 'light'): void } }
  const host = (window as Window & { Telegram?: { WebApp?: Feedback } }).Telegram?.WebApp
  try { if (host?.isVersionAtLeast?.('6.1')) host.HapticFeedback?.impactOccurred?.('light') }
  catch { /* Older or partial bridge: pressed styling remains. */ }
}

export function createOneButtonArena(initial: Playing, self: string, send: (command: Control) => void) {
  const arena = initial.arena!
  const scores = el('ol', 'tap-scores')
  scores.setAttribute('aria-label', 'Очки в раунде')
  scores.style.setProperty('--seats', String(arena.seats.length))
  const rows = arena.seats.map((id, i) => {
    const name = el('bdi', '', id === self ? 'Вы' : initial.players.find(p => p.id === id)?.name ?? 'Игрок')
    const value = el('strong')
    const status = el('small')
    status.hidden = true
    const seat = el('span', 'tap-seat', String(i + 1))
    seat.style.setProperty('--seat', palette[arena.scene.teams === true ? i % 2 : i]!)
    const row = el('li', '', seat, name, value, status)
    row.classList.toggle('mine', id === self)
    scores.append(row)
    return { value, status }
  })
  const mySeat = arena.seats.indexOf(self)
  const canvas = el('canvas', 'tap-canvas')
  canvas.width = fieldWidth / 2
  canvas.height = fieldHeight / 2
  canvas.setAttribute('aria-hidden', 'true')
  const field = el('div', 'tap-field', canvas)
  field.hidden = true
  const context = canvas.getContext('2d', { alpha: false })
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const controls = initial.rules.split('\n')[0] ?? ''
  const cue = el('p', 'tap-cue')
  cue.setAttribute('role', 'status')
  cue.setAttribute('aria-atomic', 'true')
  const ownStatus = el('strong', 'tap-status')
  const detail = el('p', 'tap-detail')
  const fill = el('span', 'tap-fill')
  const target = el('span', 'tap-target')
  const pointer = el('span', 'tap-needle')
  fill.setAttribute('aria-hidden', 'true')
  target.setAttribute('aria-hidden', 'true')
  pointer.setAttribute('aria-hidden', 'true')
  const meter = el('div', 'tap-meter', fill, target, pointer)
  meter.setAttribute('role', 'meter')
  meter.setAttribute('aria-valuemin', '0')
  meter.setAttribute('aria-valuemax', '100')
  meter.setAttribute('aria-label', 'Шкала')
  const stage = el('div', 'tap-stage', cue, ownStatus, detail, meter)
  const action = el('button', 'primary tap-action', arena.action)
  action.type = 'button'
  action.setAttribute('aria-keyshortcuts', 'Space Enter')
  const node = el('div', 'arena arena-one-button', scores, field, stage, action)
  node.dataset.game = initial.game
  let held = false
  let scale = 0.5
  const input = oneButtonInput(send, pressed => {
    held = pressed
    action.classList.toggle('held', held)
    painter.invalidate()
  })
  const handlers = new AbortController()
  const opts = { signal: handlers.signal }
  const blocked = () => node.inert || !!node.closest('[inert]') || !!document.querySelector('dialog[open]')
  let lastPointer = -Infinity
  action.onpointerdown = e => {
    if (blocked() || e.button !== 0 || !e.isPrimary || !input.press(e.pointerId)) return
    lastPointer = performance.now()
    e.preventDefault()
    try { action.setPointerCapture(e.pointerId) } catch { /* Capture may be unavailable to a synthetic event. */ }
    if (e.pointerType === 'touch') touchPulse()
  }
  action.onpointerup = action.onpointercancel = action.onlostpointercapture = e => {
    if (input.release(e.pointerId)) lastPointer = performance.now()
  }
  // Pointer activation already sent both edges. A virtual click (e.g. VoiceOver)
  // has no pointer events and therefore needs its own single pair.
  action.onclick = e => {
    if (e.detail === 0 && performance.now() - lastPointer > 350 && !blocked()) input.activate()
  }
  action.oncontextmenu = e => e.preventDefault()

  function key(e: KeyboardEvent) {
    if (e.code !== 'Space' && e.code !== 'Enter') return
    if (e.type === 'keyup') {
      if (input.release(e.code)) e.preventDefault()
      return
    }
    const target = e.target
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey ||
        (e.code === 'Enter' && target !== action) ||
        (target !== action && target instanceof Element && target.closest('button,a,input,select,textarea,[contenteditable]'))) return
    e.preventDefault()
    if (!e.repeat) input.press(e.code)
  }
  const release = () => { input.release() }
  window.addEventListener('keydown', key, opts)
  window.addEventListener('keyup', key, opts)
  window.addEventListener('blur', release, opts)
  document.addEventListener('visibilitychange', () => {
    release()
    if (!document.hidden) painter.invalidate()
  }, opts)
  window.addEventListener('pageshow', () => painter.invalidate(), opts)
  motion.addEventListener?.('change', () => painter.invalidate(), opts)

  function paint(frame: typeof arena) {
    const scene = oneButtonScene(frame.scene)
    if (!scene) return
    if (stage.dataset.tone !== scene.tone) stage.dataset.tone = scene.tone
    set(cue, scene.cue)
    const currentStatus = scene.players?.[mySeat]?.status ?? ''
    const instruction = scene.detail ?? controls
    ownStatus.hidden = !currentStatus || currentStatus === scene.cue || currentStatus === instruction
    set(ownStatus, currentStatus)
    detail.hidden = !instruction
    set(detail, instruction)
    const position = scene.players?.[mySeat]?.progress ?? scene.progress
    const zone = scene.target
    meter.hidden = position === undefined
    target.hidden = !zone
    if (position !== undefined) {
      const current = Math.round(position * 1000) / 10
      unitStyle(meter, '--pos', current)
      attr(meter, 'aria-valuenow', String(Math.round(current)))
      if (zone) {
        unitStyle(meter, '--from', zone[0] * 100)
        unitStyle(meter, '--size', (zone[1] - zone[0]) * 100)
        attr(meter, 'aria-label', 'Шкала, цель от ' + Math.round(100 * zone[0]) + ' до ' + Math.round(100 * zone[1]) + '%')
      } else {
        attr(meter, 'aria-label', 'Шкала')
      }
    }
    rows.forEach(({ value, status }, i) => {
      // Only a server snapshot can change the total.
      set(value, String(frame.scores[i] ?? scene.players?.[i]?.score ?? 0))
      const label = i === mySeat ? '' : scene.players?.[i]?.status ?? ''
      status.hidden = !label
      set(status, label)
    })
    if (!context || document.hidden) return
    const width = Math.round(fieldWidth * scale)
    const height = Math.round(fieldHeight * scale)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    context.save()
    try {
      context.setTransform(width / fieldWidth, 0, 0, height / fieldHeight, 0, 0)
      context.clearRect(0, 0, fieldWidth, fieldHeight)
      // A press can animate the right sprite locally, but never changes the
      // authoritative progress, cue, timer or score.
      const drew = drawVisualA(context, initial.game, scene, mySeat, frame.ms, held, motion.matches) ||
        drawVisualB(context, initial.game, scene, mySeat, frame.ms, held, motion.matches)
      field.hidden = !drew
      node.classList.toggle('has-visual', drew)
    } finally { context.restore() }
  }
  const painter = framePainter<typeof arena>(paint)
  const resize = new ResizeObserver(entries => {
    const rect = entries[0]?.contentRect
    if (!rect || !rect.width || !rect.height) return
    const next = canvasScale(rect.width, rect.height, window.devicePixelRatio || 1)
    if (Math.abs(next - scale) < 0.02) return
    scale = next
    painter.invalidate()
  })
  resize.observe(canvas)
  // Keep the text legible at first mount, then coalesce snapshots and presses
  // on demand. No idle animation loop and no game-state extrapolation.
  paint(arena)
  painter.update(arena)
  return {
    node, update(room: Playing) {
      if (room.arena) painter.update(room.arena)
      if (room.arena?.action && action.textContent !== room.arena.action) set(action, room.arena.action)
    }, release,
    destroy() { release(); resize.disconnect(); painter.destroy(); handlers.abort() },
  }
}
