import type { Control, Room } from '../../packages/shared/index.ts'
import { framePainter } from './arena-performance.ts'
import { oneButtonInput, oneButtonScene } from './one-button-model.ts'
import { el } from './ui.ts'

type Playing = Extract<Room, { phase: 'playing' }>

const set = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value
}
const cues = { neutral: 'Раунд', go: 'Твой ход', wait: 'Жди', good: 'Удачно', bad: 'Промах' }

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
  const rows = arena.seats.map(id => {
    const name = el('bdi', '', id === self ? 'Вы' : initial.players.find(p => p.id === id)?.name ?? 'Игрок')
    const value = el('strong')
    const status = el('small')
    status.hidden = true
    const row = el('li', '', name, value, status)
    row.classList.toggle('mine', id === self)
    scores.append(row)
    return { value, status }
  })
  const mySeat = arena.seats.indexOf(self)
  const mode = el('p', 'tap-mode')
  mode.setAttribute('aria-hidden', 'true')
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
  const stage = el('div', 'tap-stage', mode, cue, ownStatus, detail, meter)
  const action = el('button', 'primary tap-action', arena.action)
  action.type = 'button'
  action.setAttribute('aria-keyshortcuts', 'Space Enter')
  const node = el('div', 'arena arena-one-button', scores, stage, action)
  node.dataset.game = initial.game
  const input = oneButtonInput(send, held => action.classList.toggle('held', held))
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
  document.addEventListener('visibilitychange', release, opts)

  function paint(frame: typeof arena) {
    const scene = oneButtonScene(frame.scene)
    if (!scene) return
    stage.dataset.tone = scene.tone
    set(mode, cues[scene.tone])
    set(cue, scene.cue)
    const currentStatus = scene.players?.[mySeat]?.status ?? ''
    ownStatus.hidden = !currentStatus || currentStatus === scene.cue || currentStatus === scene.detail
    set(ownStatus, currentStatus)
    detail.hidden = !scene.detail
    set(detail, scene.detail ?? '')
    const position = scene.players?.[mySeat]?.progress ?? scene.progress
    const zone = scene.target
    meter.hidden = position === undefined
    target.hidden = !zone
    if (position !== undefined) {
      const current = Math.round(position * 1000) / 10
      meter.style.setProperty('--pos', current + '%')
      meter.setAttribute('aria-valuenow', String(Math.round(current)))
      if (zone) {
        meter.style.setProperty('--from', zone[0] * 100 + '%')
        meter.style.setProperty('--size', (zone[1] - zone[0]) * 100 + '%')
        meter.setAttribute('aria-label', 'Шкала, цель от ' + Math.round(100 * zone[0]) + ' до ' + Math.round(100 * zone[1]) + '%')
      } else {
        meter.setAttribute('aria-label', 'Шкала')
      }
    }
    rows.forEach(({ value, status }, i) => {
      // Only a server snapshot can change the total.
      set(value, String(frame.scores[i] ?? scene.players?.[i]?.score ?? 0))
      const label = i === mySeat ? '' : scene.players?.[i]?.status ?? ''
      status.hidden = !label
      set(status, label)
    })
  }
  const painter = framePainter<typeof arena>(paint)
  paint(arena)
  return {
    node, update(room: Playing) {
      if (room.arena) painter.update(room.arena)
      if (room.arena?.action && action.textContent !== room.arena.action) set(action, room.arena.action)
    }, release,
    destroy() { release(); painter.destroy(); handlers.abort() },
  }
}
