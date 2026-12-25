import type { ArcadeGameId, Control, Room } from '../../packages/shared/index.ts'
import { arcadeColors, type ArcadeScene } from '../../packages/games/arcade.ts'
import { createOnlineHarbor } from './online-harbor-art.mjs'
import { createOnlinePuck } from './online-puck-art.mjs'
import { createOnlineCatapult } from './online-catapult-art.mjs'
import { el } from './ui.ts'
import { framePainter } from './arena-performance.ts'
import './online-arcade.css'

type Playing = Extract<Room, { phase: 'playing' }>
export function isArcadeGame(id: Playing['game']): id is ArcadeGameId {
  return id === 'harbor-duel' || id === 'catapult-duel' || id === 'puck-duel'
}

function makeIcon(id: ArcadeGameId) {
  const img = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  img.setAttribute('viewBox', '0 0 32 32')
  img.setAttribute('aria-hidden', 'true')
  img.innerHTML = ({
    'harbor-duel': '<path d="M4 13h24m-6-6 6 6-6 6M28 22H4m6-6-6 6 6 6"/>',
    'catapult-duel': '<path d="M7 25h16m-12 0 5-9 5 9m-8-7 11-9M22 6a2.8 2.8 0 1 1 0 5.6A2.8 2.8 0 0 1 22 6Z"/>',
    'puck-duel': '<circle cx="18" cy="16" r="6"/><path d="M3 16h7m14-8 3-3m0 11h3m-6 8 3 3"/>',
  })[id]
  return img
}

export function createOnlineArcade(initial: Playing, id: ArcadeGameId, self: string, send: (control: Control) => void) {
  const arena = initial.arena!
  const seat = arena.seats.findIndex(key => key === self)
  const score = el('div', 'arcade-peers')
  const scoreCells = arena.seats.map((pid, i) => {
    const mine = pid === self
    const name = mine ? 'Вы' : initial.players.find(p => p.id === pid)?.name ?? 'Игрок'
    const label = el('span', '', name), number = el('b', '', String(arena.scores[i] ?? 0))
    const row = el('div', 'arcade-peer', el('i', '', String(i + 1)), label, number)
    row.title = name
    row.style.setProperty('--seat', arcadeColors[i]!)
    row.classList.toggle('arcade-self', mine)
    row.dataset.seat = String(i)
    score.append(row)
    return { cell: row, number }
  })
  const field = el('div', 'arcade-art')
  const pad = el('button', 'arcade-pad')
  pad.type = 'button'
  pad.setAttribute('aria-label', arena.action)
  pad.setAttribute('aria-keyshortcuts', 'Space')
  pad.append(makeIcon(id))
  pad.style.setProperty('--seat', arcadeColors[seat] ?? arcadeColors[0])
  const node = el('div', 'arcade-online', score, field, pad)
  node.dataset.game = id
  const safeSeat = Math.max(0, seat)
  const drawHarbor = id === 'harbor-duel' ? createOnlineHarbor(field, safeSeat) : undefined
  const drawCatapult = id === 'catapult-duel' ? createOnlineCatapult(field, safeSeat) : undefined
  const drawPuck = id === 'puck-duel' ? createOnlinePuck(field, safeSeat) : undefined
  const aborter = new AbortController()
  const opts = { signal: aborter.signal }
  let finger: number | null = null
  let held = false
  let keyboard = false
  function input(press: boolean, cancel = false) {
    if (held === press) return
    held = press
    pad.dataset.held = String(press)
    send({ x: 0, y: cancel ? -1 : 0, held: press })
  }
  pad.onpointerdown = event => {
    if (event.button !== 0 || finger !== null || keyboard || node.closest('[inert]')) return
    event.preventDefault()
    finger = event.pointerId
    pad.setPointerCapture(finger)
    input(true)
  }
  const pointerUp = (event: PointerEvent, cancel: boolean) => {
    if (finger !== event.pointerId) return
    finger = null
    input(false, cancel)
  }
  pad.onpointerup = e => pointerUp(e, false)
  pad.onpointercancel = e => pointerUp(e, true)
  pad.onlostpointercapture = e => pointerUp(e, true)
  pad.oncontextmenu = e => e.preventDefault()
  const keyboardDown = (e: KeyboardEvent) => {
    if (node.inert || node.closest('[inert]') || document.querySelector('dialog[open]')) return
    if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || finger !== null) return
    e.preventDefault()
    if (!keyboard && !e.repeat) { keyboard = true; input(true) }
  }
  const keyboardUp = (e: KeyboardEvent) => {
    if (e.code === 'Space' && keyboard) { e.preventDefault(); keyboard = false; input(false) }
  }
  pad.onclick = e => {
    if (e.detail !== 0 || node.closest('[inert]')) return
    if (id === 'catapult-duel') input(!held)
    else { input(true); input(false) }
  }
  function release() {
    const previous = finger
    finger = null
    if (previous !== null && pad.hasPointerCapture(previous)) pad.releasePointerCapture(previous)
    keyboard = false
    input(false, true)
  }
  window.addEventListener('keydown', keyboardDown, opts)
  window.addEventListener('keyup', keyboardUp, opts)
  window.addEventListener('blur', release, opts)
  document.addEventListener('visibilitychange', release, opts)

  const painter = framePainter<typeof arena>(frame => {
    const scene = frame.scene as unknown as ArcadeScene
    if (!scene.data || scene.kind !== id) return
    let cue = ''
    if (scene.kind === 'harbor-duel') {
      drawHarbor?.(scene.data)
      const boat = scene.data.racers[seat]
      if (boat && boat.hit > scene.data.elapsed) cue = 'bad'
      else if (boat && boat.dodge > scene.data.elapsed) cue = 'good'
    } else if (scene.kind === 'catapult-duel') {
      drawCatapult?.(scene.data)
      const a = scene.data.archers[seat]
      if (a?.starts !== undefined && a.starts >= 0 && Math.abs(a.power - a.goal) <= .135) cue = 'go'
      if (a?.shot?.hit) cue = 'good'
    } else {
      drawPuck?.(scene.data)
      const p = scene.data
      if (seat === p.defender && Math.abs(p.y) > .27 && p.y * p.vy > 0) cue = 'go'
      scoreCells.forEach(({ cell }, i) => cell.classList.toggle('arcade-receiver', i === p.defender && p.vy !== 0))
    }
    pad.dataset.cue = cue
    frame.scores.forEach((value, i) => {
      const o = scoreCells[i]?.number
      if (o && o.textContent !== String(value)) o.textContent = String(value)
    })
  })
  painter.update(arena)
  return {
    node, release,
    update(next: Playing) { if (next.arena) painter.update(next.arena) },
    destroy() { aborter.abort(); painter.destroy() },
  }
}

