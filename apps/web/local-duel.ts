import { LOCAL_GAMES, LocalRound, matchCredits, type LocalId, type Pair, type Player } from './local-duel-engine.ts'
import { createHarbor } from './local-duel-harbor.mjs'
import { createCatapult, createPuck } from './local-duel-art.ts'
import { button, el, tool } from './ui.ts'
import './local-duel.css'

const names = ['Коралл', 'Мята'] as const
const indices = [0, 1] as const
const keys: Record<string, Player> = { KeyA: 0, KeyL: 1 }

type Stage = { update(): void }
const tickets = {
  harbor: 'Лови просвет', catapult: 'Поймай силу', puck: 'Отбей шайбу',
} as const
function padIcon(id: LocalId) {
  const ns = 'http://www.w3.org/2000/svg'
  const img = document.createElementNS(ns, 'svg')
  img.setAttribute('viewBox', '0 0 32 32')
  img.setAttribute('aria-hidden', 'true')
  img.innerHTML = ({
    harbor: '<path d="M4 13h24m-6-6 6 6-6 6M28 22H4m6-6-6 6 6 6"/>',
    catapult: '<path d="M7 25h16m-12 0 5-9 5 9m-8-7 11-9M22 6a2.8 2.8 0 1 1 0 5.6A2.8 2.8 0 0 1 22 6Z"/>',
    puck: '<circle cx="18" cy="16" r="6"/><path d="M3 16h7m14-8 3-3m0 11h3m-6 8 3 3"/>',
  })[id]
  return img
}

export function createLocalDuel(exit: () => void) {
  const shell = el('section', 'local-duel')
  const aborter = new AbortController()
  let game: LocalRound | undefined
  let stage: Stage | undefined
  let frame = 0
  let previous = 0
  let drawAt = 0
  let goAt = 0
  let order: LocalId[] = []
  let index = 0
  let totals: Pair<number> = [0, 0]
  const log: { id: LocalId, score: Pair<number> }[] = []
  const pointers = new Map<number, Player>()
  let mirror = true

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    releaseAll()
    game = undefined
    stage = undefined
  }
  function releaseAll() {
    for (const p of indices) game?.input(p, false, true)
    pointers.clear()
  }
  function dismiss() {
    stop()
    aborter.abort()
    exit()
  }

  function orientation() {
    const control = tool('Повернуть подпись второго игрока', 'replay', () => {
      mirror = !mirror
      shell.dataset.mirror = String(mirror)
      control.setAttribute('aria-pressed', String(mirror))
      control.title = mirror ? 'Игроки напротив друг друга' : 'Игроки сидят рядом'
    })
    control.classList.add('duel-turn')
    control.setAttribute('aria-pressed', String(mirror))
    control.title = mirror ? 'Игроки напротив друг друга' : 'Игроки сидят рядом'
    return control
  }

  function top(label: string, close: () => void, turn = true) {
    return el('header', 'duel-head', tool('Назад', 'back', close), el('small', 'duel-eyebrow', label), ...(turn ? [orientation()] : []))
  }

  function titleCard() {
    const mural = el('div', 'duel-mural', el('span', 'mural-disc mural-mint'), el('span', 'mural-disc mural-peach'), el('span', 'mural-glint'))
    mural.setAttribute('aria-hidden', 'true')
    return el('div', 'duel-copy', mural, el('h1', '', 'Один экран. Два игрока.'),
      el('p', '', 'Садитесь по краям телефона. Каждый управляет своей цветной кнопкой. Интернет для раунда не нужен.'))
  }

  function pick() {
    stop()
    shell.className = 'local-duel duel-setup'
    shell.dataset.mirror = String(mirror)
    const list = el('div', 'duel-catalog')
    for (const def of LOCAL_GAMES) {
      const row = button('', () => startSet([def.id]), 'duel-pick')
      row.dataset.localGame = def.id
      row.append(el('span', 'duel-game-icon', def.icon), el('span', 'duel-game-copy', el('b', '', def.title),
        el('small', '', tickets[def.id])), el('span', 'duel-play-arrow', '›'))
      list.append(row)
    }
    const match = button('Матч из трёх игр', () => startSet(LOCAL_GAMES.map(g => g.id)), 'duel-main', 'play')
    match.dataset.localMatch = ''
    shell.replaceChildren(top('Локальные дуэли', dismiss), titleCard(), match,
      el('div', 'duel-rule-caption', 'или выберите одну игру'), list,
      el('small', 'duel-keyhint', 'На клавиатуре: A — Коралл, L — Мята'))
  }

  function startSet(ids: LocalId[]) {
    stop()
    order = [...ids]
    index = 0
    totals = [0, 0]
    log.length = 0
    ready()
  }

  function ready() {
    const id = order[index]!
    const def = LOCAL_GAMES.find(g => g.id === id)!
    shell.className = 'local-duel duel-setup duel-brief'
    shell.dataset.game = id
    const illustration = el('div', 'duel-preview-art')
    const demo = new LocalRound(id, 1)
    if (id === 'harbor') demo.advance(1.7)
    else if (id === 'puck') demo.advance(1.49)
    const v = demo.view()
    if (v.id === 'harbor') createHarbor(illustration)(v.scene)
    else if (v.id === 'catapult') createCatapult(illustration)(v.scene)
    else createPuck(illustration)(v.scene)
    const start = button('Начать дуэль', () => play(def.id), 'duel-main', 'play')
    start.dataset.startDuel = ''
    shell.replaceChildren(top(order.length > 1 ? 'Игра ' + (index + 1) + ' из ' + order.length : 'Дуэль', pick),
      el('div', 'duel-brief-image', illustration, el('span', '', def.icon)),
      el('div', 'duel-brief-text', el('h1', '', def.title), el('p', '', def.rule)),
      el('div', 'duel-how', el('span', 'duel-side-mint', 'Мята · сверху'), el('span', 'duel-side-peach', 'Коралл · снизу')),
      start)
    start.focus({ preventScroll: true })
  }

  function play(id: LocalId) {
    game = new LocalRound(id, Math.floor(Math.random() * 2 ** 32))
    shell.className = 'local-duel duel-active'
    shell.dataset.game = id
    const artwork = el('div', 'duel-artwork')
    const timer = el('b', 'duel-timer', '2')
    const cover = el('div', 'duel-countdown', el('b', '', '2'))
    const details = el('div', 'duel-details', el('small', '', game.level.title), timer)
    const pause = tool('Выйти из этой дуэли', 'back', pick)
    pause.classList.add('duel-exit')
    const info = el('div', 'duel-game-head', pause, details, orientation())
    const scores: Pair<HTMLElement> = [el('b', 'duel-score', '0'), el('b', 'duel-score', '0')]
    const scoreHUD = el('div', 'duel-score-hud')
    for (const p of indices) {
      const area = el('div', 'duel-score-side', scores[p])
      area.dataset.scorePlayer = String(p)
      area.setAttribute('aria-label', names[p] + ': счёт')
      scoreHUD.append(area)
    }
    let pads!: Pair<HTMLButtonElement>
    pads = indices.map(p => {
      const key = el('button', 'duel-pad')
      key.append(padIcon(id))
      key.type = 'button'
      key.dataset.player = String(p)
      key.setAttribute('aria-label', names[p] + ': ' + game!.level.action)
      key.setAttribute('aria-keyshortcuts', p === 0 ? 'A' : 'L')
      key.onpointerdown = event => {
        if (event.button !== 0 || !game || !goAt || pointers.has(event.pointerId) ||
            [...pointers.values()].includes(p)) return
        event.preventDefault()
        pointers.set(event.pointerId, p)
        key.setPointerCapture(event.pointerId)
        setInput(p, true)
      }
      function end(event: PointerEvent, cancel: boolean) {
        if (pointers.get(event.pointerId) !== p) return
        pointers.delete(event.pointerId)
        setInput(p, false, cancel)
      }
      key.onpointerup = e => end(e, false)
      key.onpointercancel = e => end(e, true)
      key.onlostpointercapture = e => end(e, true)
      key.onkeydown = e => {
        if (e.code !== 'Space' && e.code !== 'Enter') return
        e.preventDefault()
        if (!e.repeat) setInput(p, true)
      }
      key.onkeyup = e => {
        if (e.code !== 'Space' && e.code !== 'Enter') return
        e.preventDefault()
        setInput(p, false)
      }
      key.onclick = e => {
        // Keyboard handlers suppress their native click. A synthesized access
        // click can toggle charging, and strikes/swaps once in the other games.
        if (e.detail !== 0) return
        if (id === 'catapult') setInput(p, !game?.pressed[p])
        else { setInput(p, true); setInput(p, false) }
      }
      return key
    }) as Pair<HTMLButtonElement>

    function setInput(p: Player, down: boolean, cancel = false) {
      if (!goAt || !game || (down && document.hidden)) return
      if (game.input(p, down, cancel)) {
        pads[p].dataset.held = String(down)
      }
    }

    const place = el('div', 'duel-field', artwork, scoreHUD, cover)
    shell.replaceChildren(info, pads[1], place, pads[0])
    const updateHarbor = id === 'harbor' ? createHarbor(artwork) : undefined
    const updateCatapult = id === 'catapult' ? createCatapult(artwork) : undefined
    const updatePuck = id === 'puck' ? createPuck(artwork) : undefined
    previous = performance.now()
    const introStart = previous
    goAt = 0
    drawAt = 0
    const sceneGame = game
    stage = {
      update() {
        const view = sceneGame.view()
        if (view.id === 'harbor') updateHarbor?.(view.scene)
        else if (view.id === 'catapult') updateCatapult?.(view.scene)
        else updatePuck?.(view.scene)
        timer.textContent = Math.ceil(sceneGame.level.duration - sceneGame.elapsed) + ' с'
        const points = sceneGame.scores()
        for (const p of indices) {
          const pad = pads[p]
          pad.dataset.held = String(sceneGame.pressed[p])
          scores[p].textContent = String(points[p])
          let cue = ''
          if (view.id === 'catapult') {
            const a = view.scene.archers[p]
            if ((a.held && Math.abs(a.goal - a.power) <= .115) || a.shot?.hit) cue = 'good'
            else if ((a.held && a.power > a.goal + .115) || a.shot) cue = 'bad'
          } else if (view.id === 'harbor') {
            if (view.scene.racers[p].hit > sceneGame.elapsed) cue = 'bad'
            else if (view.scene.racers[p].dodge > sceneGame.elapsed) cue = 'good'
          } else {
            const h = view.scene
            const coming = p === 0 ? h.vy > 0 : h.vy < 0
            if (coming && Math.abs(h.y) > .71 && Math.sign(h.y) === Math.sign(h.vy)) cue = 'good'
          }
          if (pad.dataset.cue !== cue) pad.dataset.cue = cue
        }
      },
    }
    stage.update()
    function step(now: number) {
      if (!stage || game !== sceneGame) return
      const dt = document.hidden ? 0 : Math.min(.09, Math.max(0, (now - previous) / 1000))
      previous = now
      if (!goAt) {
        const remaining = Math.ceil((introStart + 1800 - now) / 1000)
        if (remaining > 0) cover.firstElementChild!.textContent = String(remaining)
        else { goAt = now; cover.hidden = true }
      } else {
        sceneGame.advance(dt)
        if (now - drawAt >= 1000 / 59 || sceneGame.done) { stage.update(); drawAt = now }
        if (sceneGame.done) { result(); return }
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  function result() {
    if (!game) return
    const score = game.scores()
    const credit = matchCredits(score)
    totals[0] += credit[0]; totals[1] += credit[1]
    log.push({ id: game.level.id, score })
    stop()
    const final = index >= order.length - 1
    const val = final && order.length > 1 ? totals : score
    const winner = val[0] === val[1] ? -1 : val[0] > val[1] ? 0 : 1
    shell.className = 'local-duel duel-setup duel-result'
    const title = winner === -1 ? 'Ничья' : 'Победа: ' + names[winner as Player]
    const tally = el('div', 'duel-tally',
      el('span', 'duel-tally-peach', names[0], el('b', '', String(val[0]))),
      el('strong', '', ':'), el('span', 'duel-tally-mint', names[1], el('b', '', String(val[1]))))
    const actions = final
      ? [button('Реванш', () => startSet(order), 'duel-main', 'replay'), button('К списку игр', pick, 'duel-subtle')]
      : [button('Следующая игра', () => { index++; ready() }, 'duel-main', 'play')]
    const breakdown = el('div', 'duel-breakdown')
    if (order.length > 1) log.forEach(r => {
      breakdown.append(el('p', '', LOCAL_GAMES.find(g => g.id === r.id)!.title, el('b', '', r.score.join(' : '))))
    })
    shell.replaceChildren(top(final ? 'Итог' : 'Дуэль сыграна', pick), el('h1', '', title), tally, breakdown, ...actions)
    actions[0]!.focus({ preventScroll: true })
  }

  const opts = { signal: aborter.signal }
  window.addEventListener('keydown', (event) => {
    const p = keys[event.code]
    if (p === undefined || !game || !goAt) return
    event.preventDefault()
    if (!event.repeat) game.input(p, true)
  }, opts)
  window.addEventListener('keyup', (event) => {
    const p = keys[event.code]
    if (p === undefined || !game || !goAt) return
    event.preventDefault()
    game.input(p, false)
  }, opts)
  window.addEventListener('blur', releaseAll, opts)
  window.addEventListener('pagehide', releaseAll, opts)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll()
    previous = performance.now()
  }, opts)
  pick()
  return { node: shell, back: () => shell.classList.contains('duel-active') || !shell.querySelector('[data-local-match]') ? pick() : dismiss(), destroy: () => { stop(); aborter.abort() } }
}

