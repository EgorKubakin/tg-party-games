import {
  catalog,
  ids,
  directions,
  places,
  points,
  schedule,
  start,
  type Id,
  type Frame,
} from '../packages/games/src/index.ts'
import { idle } from '../packages/games/src/model.ts'
import { palette } from './draw.ts'
import { poster, categories, tone } from './poster.ts'
import { render } from './render.ts'
import { icon, type Icon } from './icons.ts'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s))
const hide = (s: string, hidden: boolean) => ($(s).hidden = hidden)
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const keys = [
  ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Space'],
  ['KeyA', 'KeyW', 'KeyD', 'KeyS', 'KeyE'],
  ['KeyJ', 'KeyI', 'KeyL', 'KeyK', 'KeyO'],
  ['KeyF', 'KeyT', 'KeyH', 'KeyG', 'KeyY'],
]
const dirs = ['← ↑ ↓ →', 'W A S D', 'I J K L', 'T F G H']
const hits = ['Пробел', 'E', 'O', 'Y']
const people = [true, false, false, false]
const name = (i: number) => (people[i] ? 'Игрок ' : 'Бот ') + (i + 1)
const avatar = (i: number) =>
  '<span class="avatar" aria-hidden="true" style="--color:' + palette[i] + '"></span>'
const kbd = (s: string) => '<kbd>' + s + '</kbd>'
const touch = () => matchMedia('(pointer:coarse),(max-width:600px)').matches
const paletteFor = (i: number) => (teams() ? palette[i % 2] : palette[i])
const dialog = $<HTMLDialogElement>('#dialog')
let selected: Id = 'ice',
  n = 2,
  cup = false,
  audio = true
let ctx: AudioContext | undefined
function sfx(hz = 560, duration = 0.05, end = 330) {
  if (!audio || !window.AudioContext) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime
    oscillator.frequency.value = hz
    oscillator.frequency.exponentialRampToValueAtTime(end, t + duration)
    gain.gain.setValueAtTime(0.052, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(t + duration)
  } catch {
    audio = false
  }
}
function sounds() {
  all('.audio').forEach((el) => {
    el.innerHTML = icon(audio ? 'sound' : 'silent')
    el.setAttribute('aria-label', audio ? 'Выключить звук' : 'Включить звук')
    el.onclick = () => {
      audio = !audio
      sounds()
      sfx()
    }
  })
}
function showModal(
  symbol: Icon,
  title: string,
  body: string,
  buttons: [string, () => void][],
  escape?: () => void,
) {
  dialog.innerHTML = '<div class="leadicon">' + icon(symbol) + '</div><h2>' + title + '</h2>' + body
  buttons.forEach(([label, callback], i) => {
    const el = document.createElement('button')
    el.className = i === 0 ? 'primary' : 'secondary'
    el.textContent = label
    el.onclick = () => {
      dialog.close()
      callback()
    }
    dialog.append(el)
  })
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (escape) {
      dialog.close()
      escape()
    }
  }
  dialog.showModal()
}
function help() {
  const rows = keys
    .map(
      (_, i) =>
        '<div class="keyrow">' +
        avatar(i) +
        '<span>Игрок ' +
        (i + 1) +
        '</span>' +
        kbd(dirs[i]) +
        kbd(hits[i]) +
        '</div>',
    )
    .join('')
  showModal(
    'pad',
    'Как играть',
    '<p>Выбери игру и число участников. Нажми «Бот» и выбери «Игрок», чтобы сыграть с другом на одном экране.</p>' +
      rows +
      '<p>Слева указаны клавиши движения, справа — действие. На телефоне появятся джойстик и кнопка. Пауза — Esc.</p><p>В турнире пять разных игр. За места с первого по четвёртое даём 3, 2, 1 и 0 баллов. При равном счёте место общее.</p>',
    [['Понятно', () => {}]],
    () => {},
  )
}
const teams = () => current === 'football' && n === 4 && $<HTMLInputElement>('#teams').checked
function roster() {
  const list = $('#roster')
  list.dataset.n = String(n)
  all('.count button').forEach((el, i) => el.setAttribute('aria-pressed', String(n === i + 2)))
  list.innerHTML = ''
  for (let i = 0; i < n; i++) {
    const row = document.createElement('div')
    row.className = 'player'
    const label = people[i]
      ? touch()
        ? 'На экране'
        : (cup || directions(selected) ? dirs[i].replaceAll(' ', '') + ' + ' : '') + hits[i]
      : 'Бот'
    row.innerHTML =
      avatar(i) +
      '<b>' +
      name(i) +
      '</b><div class="chooser">' +
      icon(people[i] ? (touch() ? 'touch' : 'keyboard') : 'bot') +
      label +
      (i ? icon('down') : '') +
      '</div>'
    if (i) {
      const select = document.createElement('select')
      select.setAttribute('aria-label', 'Управление участником ' + (i + 1))
      select.innerHTML = '<option value="bot">Бот</option><option value="human">Игрок</option>'
      select.value = people[i] ? 'human' : 'bot'
      select.onchange = () => {
        people[i] = select.value === 'human'
        sfx()
        roster()
      }
      row.lastChild!.appendChild(select)
    }
    list.append(row)
  }
  hide('#teamField', n !== 4 || (!cup && selected !== 'football'))
}
function feature() {
  const id = cup ? 'reaction' : selected
  const [title, desc, action] = catalog[id]
  const [, b] = tone(id)
  $('.feature').style.setProperty('--bg', b)
  poster($<HTMLCanvasElement>('#poster'), id)
  $('#title').textContent = cup ? 'Турнир' : title
  $('#title').classList.toggle('long', !cup && title.split(' ').some((x) => x.length > 9))
  $('#summary').textContent = cup
    ? 'Пять случайных игр без повторов. Собери больше всех баллов и выиграй турнир!'
    : desc
  $('#category').innerHTML = icon(cup ? 'trophy' : 'zap') + (cup ? '5 раундов' : categories[ids.indexOf(id)])
  $('#binding').innerHTML = cup
    ? 'Баллы за места' + [3, 2, 1, 0].map((x) => kbd(String(x))).join('')
    : (directions(id) ? kbd('← ↑ ↓ →') + ' Движение ' : '') + kbd('Пробел') + ' ' + action
  $('#solo').setAttribute('aria-pressed', String(!cup))
  $('#cup').setAttribute('aria-pressed', String(cup))
  $('#play span').textContent = cup ? 'Начать турнир' : 'Играть'
  all('.tile').forEach((el, i) => el.setAttribute('aria-pressed', String(!cup && ids[i] === selected)))
  roster()
}
function pick(id: Id) {
  cup = false
  selected = id
  sfx()
  feature()
  if ($('.feature').getBoundingClientRect().top < 0)
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
}
function init() {
  all('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon as Icon)))
  sounds()
  for (const id of ids) {
    const button = document.createElement('button')
    button.className = 'tile'
    button.innerHTML =
      '<canvas aria-hidden="true"></canvas><strong>' +
      catalog[id][0] +
      '</strong><span class="check">' +
      icon('check') +
      '</span>'
    poster(button.querySelector('canvas')!, id, true)
    button.onclick = () => pick(id)
    $('#games').append(button)
  }
  $('#solo').onclick = () => pick(selected)
  $('#cup').onclick = () => {
    cup = true
    sfx()
    feature()
  }
  $('#help').onclick = help
  $('#random').onclick = () =>
    pick(ids[(ids.indexOf(selected) + 1 + (seed() % (ids.length - 1))) % ids.length])
  all('.count button').forEach(
    (el, i) =>
      (el.onclick = () => {
        n = i + 2
        sfx()
        roster()
      }),
  )
  $('#play').onclick = begin
  $('#pause').onclick = () => pause()
  $('#back').onclick = () => pause(true)
  matchMedia('(pointer:coarse),(max-width:600px)').onchange = roster
  feature()
  new ResizeObserver(() => {
    if (!$('#home').hidden) poster($<HTMLCanvasElement>('#poster'), cup ? 'reaction' : selected)
  }).observe($('.feature'))
}
let game: ReturnType<typeof start> | undefined
let current: Id = 'ice',
  order: Id[] = [],
  round = 0,
  totals: number[] = []
let active = false,
  paused = false,
  elapsed = 0,
  origin = 0,
  raf = 0,
  serial = 0
let lastScores: number[] = []
const down = new Set<string>(),
  sticks = keys.map(() => idle())
function resetInputs() {
  down.clear()
  for (let i = 0; i < n; i++) {
    sticks[i] = idle()
    game?.release(i, Math.max(0, elapsed))
  }
  all('.knob').forEach((k) => (k.style.transform = ''))
  all('.pressed').forEach((k) => k.classList.remove('pressed'))
}
function send(i: number) {
  if (!active || !game || paused || !people[i]) return
  const k = keys[i],
    s = sticks[i],
    v = (a: number, b: number) => Number(down.has(k[a])) - Number(down.has(k[b]))
  const control = { x: s.x || v(2, 0), y: s.y || v(3, 1), held: s.held || down.has(k[4]) }
  elapsed = performance.now() - origin
  if (elapsed >= 0) game.input(i, serial++, control, elapsed)
}
function handleKey(e: KeyboardEvent) {
  if (dialog.open && e.code === 'Space' && e.repeat) {
    e.preventDefault()
    return
  }
  if (!active || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
    e.preventDefault()
    pause()
    return
  }
  const i = keys.findIndex((row) => row.includes(e.code))
  if (i < 0 || i >= n || !people[i]) return
  e.preventDefault()
  if (e.repeat) return
  if (e.type === 'keydown') {
    down.add(e.code)
    if (e.code === keys[i][4] && elapsed >= 0) sfx(370, 0.045, 580)
  } else down.delete(e.code)
  send(i)
}
window.addEventListener('keydown', handleKey)
window.addEventListener('keyup', handleKey)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active && !paused) pause()
})
window.addEventListener('blur', () => {
  if (active && !paused) pause()
})
function pointer(el: HTMLElement, i: number, stick: boolean) {
  let pid = -1
  const knob = el.querySelector<HTMLElement>('.knob')
  const move = (e: PointerEvent) => {
    if (pid !== e.pointerId || !knob) return
    const box = el.getBoundingClientRect(),
      r = box.width * 0.3,
      dx = e.clientX - box.x - box.width / 2,
      dy = e.clientY - box.y - box.height / 2
    const d = Math.hypot(dx, dy),
      k = Math.max(r, d)
    sticks[i].x = d > r * 0.12 ? dx / k : 0
    sticks[i].y = d > r * 0.12 ? dy / k : 0
    knob.style.transform = 'translate(' + (dx / k) * r + 'px,' + (dy / k) * r + 'px)'
    send(i)
  }
  el.oncontextmenu = (e) => e.preventDefault()
  el.onpointerdown = (e) => {
    if (pid !== -1 || paused) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    pid = e.pointerId
    if (stick) move(e)
    else {
      sticks[i].held = true
      el.classList.add('pressed')
      send(i)
      sfx(370, 0.045, 580)
    }
  }
  el.onpointermove = move
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      (e) => {
        if (pid !== e.pointerId) return
        pid = -1
        if (stick) {
          sticks[i].x = sticks[i].y = 0
          knob!.style.transform = ''
        } else {
          el.classList.remove('pressed')
          sticks[i].held = false
        }
        send(i)
      }
}
function controls() {
  const action = catalog[current][2],
    dir = directions(current)
  $('#actions').innerHTML = ''
  $('#hud').innerHTML = ''
  const multi = people.slice(0, n).filter(Boolean).length > 1
  $('#actions').classList.toggle('multi', multi)
  for (let i = 0; i < n; i++) {
    const entry = document.createElement('div')
    entry.className = 'score'
    entry.innerHTML = avatar(teams() ? i % 2 : i) + '<span>' + name(i) + '</span><b>0</b>'
    $('#hud').append(entry)
    if (!people[i]) continue
    const tip = document.createElement('div')
    tip.className = 'keytip'
    tip.style.setProperty('--color', paletteFor(i))
    tip.innerHTML = '<b>' + (i + 1) + '</b>' + (dir ? kbd(dirs[i]) : '') + kbd(hits[i]) + ' ' + action
    $('#actions').append(tip)
    const touchpad = document.createElement('div')
    touchpad.className = 'touch'
    touchpad.style.setProperty('--color', paletteFor(i))
    touchpad.innerHTML =
      (dir ? '<div class="stick"><div class="knob"></div></div>' : '') +
      '<button class="actionbtn">' +
      (multi ? '<b>' + (i + 1) + '</b>' : '') +
      action +
      '</button>'
    $('#actions').append(touchpad)
    if (dir) pointer(touchpad.querySelector<HTMLElement>('.stick')!, i, true)
    pointer(touchpad.querySelector<HTMLElement>('.actionbtn')!, i, false)
  }
}
function begin() {
  sfx(280, 0.13, 880)
  totals = Array(n).fill(0)
  round = 0
  order = cup ? schedule(seed()) : [selected]
  hide('#home', true)
  hide('#game', false)
  window.scrollTo(0, 0)
  setup()
}
const tips: Partial<Record<Id, string>> = {
  gold: 'Доставь монеты на базу своего цвета. При столкновении теряешь половину груза.',
  space: 'Вези кристаллы на станцию своего цвета. Обломки отнимают по кристаллу.',
  lava: 'Зажми направление и прыгни на соседнюю плиту. Жёлтые плиты скоро рухнут!',
  football: 'Забивай в чужие ворота (+1) и защищай свои (−1). Удар без направления — автоприцел.',
  maze: 'Доберись до звезды. Зелёные двери открыты, красные закрыты.',
  fish: 'Нажми для заброса и ещё раз, когда поплавок нырнёт. Карась даёт 1, окунь 2, щука 4 очка.',
}
function setup() {
  current = order[round]
  const [title, rules] = catalog[current]
  const team = teams()
  const bots = people.slice(0, n).flatMap((human, i) => (human ? [] : [i]))
  game = start(current, { n, seed: seed(), mode: team ? 'teams' : 'solo', bots })
  lastScores = Array(n).fill(0)
  $('#gt').textContent = title
  $('#round').textContent = cup
    ? 'Турнир · Раунд ' + (round + 1) + ' из 5'
    : team
      ? 'Команды 2×2'
      : 'Мини-игра'
  $('#explain').textContent = team
    ? 'Синие — 1 и 3. Красные — 2 и 4. Удар без направления автоматически целится в чужие ворота.'
    : (tips[current] ?? rules)
  elapsed = -2200
  serial = 0
  active = false
  paused = false
  resetInputs()
  controls()
  paint(game.view())
  const go = () => {
    hide('#countdown', false)
    $('#countdown').textContent = '3'
    active = true
    origin = performance.now() - elapsed
    raf = requestAnimationFrame(tick)
  }
  if (cup)
    showModal(
      'flag',
      title,
      '<p>Раунд ' +
        (round + 1) +
        ' из 5</p><p>' +
        $('#explain').textContent +
        '</p><p>Действие — ' +
        catalog[current][2].toLowerCase() +
        '</p>',
      [
        ['Начать раунд', go],
        ['В меню', home],
      ],
    )
  else go()
}
function paint(f: Frame<Id>) {
  render($<HTMLCanvasElement>('#scene'), f)
  const duration = catalog[current][3]
  const secs = duration ? Math.ceil(duration - f.ms / 1000) : Math.floor(f.ms / 1000)
  $('#clock').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')
  const s = f.scene
  all('.score').forEach((el, i) => {
    const dead = ('actors' in s && !s.actors[i].alive) || ('lanes' in s && !s.lanes[i].alive)
    el.classList.toggle('out', dead)
    const v = f.scores[i] + (current === 'heat' ? ' м' : '')
    const b = el.querySelector('b')!
    if (b.textContent !== v) b.textContent = v
  })
  if (current !== 'heat' && current !== 'paint') {
    if (f.scores[0] > lastScores[0]) sfx(440, 0.13, 980)
    if (f.scores[0] < lastScores[0]) sfx(290, 0.14, 90)
  }
  lastScores = f.scores
}
function tick() {
  if (!active || !game || paused) return
  const prev = elapsed
  elapsed = performance.now() - origin
  hide('#countdown', elapsed >= 0)
  if (elapsed < 0) {
    const value = String(Math.ceil(-elapsed / 740))
    const countdown = $('#countdown')
    if (countdown.textContent !== value) {
      countdown.textContent = value
      sfx(490, 0.08, 310)
    }
  } else {
    if (prev < 0 || game.ms === 0) {
      for (let i = 0; i < n; i++) send(i)
      sfx(550, 0.11, 1250)
    }
    const before = game.ms
    game.advance(elapsed)
    if (game.ms !== before || game.done) paint(game.view())
    if (game.done) {
      complete()
      return
    }
  }
  raf = requestAnimationFrame(tick)
}
function home() {
  cancelAnimationFrame(raf)
  active = paused = false
  resetInputs()
  game = undefined
  hide('#game', true)
  hide('#home', false)
  hide('#countdown', true)
  window.scrollTo(0, 0)
}
function pause(exit = false) {
  if (!active || paused || !game) return
  cancelAnimationFrame(raf)
  paused = true
  resetInputs()
  const resume = () => {
    origin = performance.now() - elapsed
    paused = false
    raf = requestAnimationFrame(tick)
  }
  const buttons: [string, () => void][] = [['Продолжить', resume]]
  if (!cup) buttons.push(['Сыграть заново', setup])
  buttons.push(['Выйти в меню', home])
  showModal(
    exit ? 'home' : 'pause',
    exit ? 'Завершить игру?' : 'Пауза',
    '<p>' + (exit ? 'При выходе текущий результат не сохранится.' : $('#explain').textContent) + '</p>',
    buttons,
    resume,
  )
}
function table(scores: number[], awards?: number[]) {
  const rank = places(scores)
  return rank
    .map((p, i) => ({ i, p }))
    .sort((a, b) => a.p - b.p)
    .map(
      ({ i, p }) =>
        '<div class="result ' +
        (p === 1 ? 'win' : '') +
        '">' +
        p +
        '. ' +
        avatar(awards || !cup ? (teams() ? i % 2 : i) : i) +
        name(i) +
        '<b>' +
        scores[i] +
        (current === 'heat' && (awards || !cup) ? ' м' : '') +
        '</b>' +
        (awards ? '<small>+' + awards[i] + ' → ' + totals[i] + '</small>' : '') +
        '</div>',
    )
    .join('')
}
function headline(scores: number[], final = false) {
  const winners = places(scores).flatMap((p, i) => (p === 1 ? [i] : []))
  if (!final && teams())
    return winners.length === 4 ? 'Ничья!' : winners[0] === 0 ? 'Победа синих!' : 'Победа красных!'
  return winners.length === 1
    ? name(winners[0]) + ' победил!'
    : winners.length === n
      ? 'Ничья!'
      : 'Общее первое место'
}
function complete() {
  active = false
  resetInputs()
  sfx(380, 0.32, 1130)
  const scores = game!.view().scores
  const awards = cup ? points(scores) : undefined
  if (awards) totals = totals.map((v, i) => v + awards[i])
  const final = () => {
    showModal(
      'trophy',
      headline(totals, true),
      '<p>Итоги турнира за пять игр</p>' + table(totals),
      [
        ['Реванш', begin],
        ['В меню', home],
      ],
      home,
    )
  }
  const next = () => {
    round++
    setup()
  }
  const last = round === order.length - 1
  const lead = cup
    ? '<p>Раунд ' + (round + 1) + ' из 5 · ' + catalog[current][0] + '</p>'
    : '<p>' + catalog[current][0] + '</p>'
  showModal(
    'trophy',
    headline(scores),
    lead + table(scores, awards) + (cup ? '<p>Справа — баллы за раунд и новая сумма.</p>' : ''),
    [
      [cup ? (last ? 'Итоги турнира' : 'Дальше') : 'Ещё раз', cup ? (last ? final : next) : begin],
      ['В меню', home],
    ],
    home,
  )
}
init()
