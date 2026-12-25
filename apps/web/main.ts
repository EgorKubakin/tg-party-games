/// <reference types="vite/client" />
import './style.css'
import { ROUNDS } from '../../packages/shared/index.ts'
import { createArena } from './arena.ts'
import { createLocalDuel } from './local-duel.ts'
import { Connection, type View } from './connection.ts'
import { copyText, getInitData, inviteLink, inviteMessage, launchRoomCode, platformReady, preparePlatform, setArenaGestureLock, shareInvite, showBack } from './telegram.ts'
import { button, el, tool } from './ui.ts'
import { createBoard } from './board.ts'
import { canStart, clock, codeError, messages, normalizeCode } from './model.ts'
import * as screens from './screens.ts'

const app = document.querySelector<HTMLElement>('#app')!
const sheet = document.querySelector<HTMLDialogElement>('#sheet')!
const cover = document.querySelector<HTMLElement>('#cover')!
const notice = document.querySelector<HTMLElement>('#notice')!
const bot = import.meta.env.VITE_BOT_USERNAME ?? ''
const inviteMode = import.meta.env.VITE_TELEGRAM_INVITE_MODE === 'bot' ? 'bot' : 'main'
const connectionQuality = el('small', 'count')
connectionQuality.hidden = true
connectionQuality.title = 'Время туда и обратно от телефона до игрового сервера'

function showRoundTrip(roundTripMs: number | null) {
  connectionQuality.hidden = roundTripMs === null
  if (roundTripMs !== null) connectionQuality.textContent = 'Пинг ' + roundTripMs + ' мс'
}
let connection: Connection | undefined
let state: View
const localDuelPreview = import.meta.env.DEV && ['127.0.0.1', 'localhost'].includes(location.hostname)
let localDuel: ReturnType<typeof createLocalDuel> | undefined
let board: (ReturnType<typeof createBoard> & { roundId: string }) | undefined
let arena: ReturnType<typeof createArena> & { roundId: string } | undefined
let demoNow: number | undefined
let ignoredInvite = false
let pending = false
let noticeTimeout: ReturnType<typeof setTimeout>

function notify(text: string) {
  clearTimeout(noticeTimeout)
  notice.replaceChildren(text)
  notice.hidden = false
  noticeTimeout = setTimeout(() => { notice.hidden = true }, 3000)
}

function displaySheet(title: string, ...items: HTMLElement[]) {
  arena?.release()
  const heading = el('h2', '', title)
  heading.id = 'sheet-title'
  sheet.replaceChildren(el('header', 'bar', heading, tool('Закрыть', 'close', () => sheet.close())), ...items)
  if (!sheet.open) sheet.showModal()
  showBack(true, !!state.room)
}

function help() {
  displaySheet('Как играть',
    el('ol', 'quick-guide',
      el('li', '', 'Создай комнату и отправь друзьям код или ссылку.'),
      el('li', '', `Когда все нажмут «Готов», ведущий запустит матч. В аркаде две или три игры, в классике — ${ROUNDS}.`),
      el('li', '', 'У каждого своя кнопка. Перед раундом покажем правила, во время игры смотри на свою фишку и поле.'),
      el('li', '', 'За места в каждой игре дают 3, 2, 1 или 0 баллов. Побеждает тот, кто набрал больше за весь матч.')),
    screens.gameGuide(),
    button('Понятно', () => sheet.close(), 'primary'))
}

function send(command: Parameters<Connection['send']>[0]) {
  if (demoNow !== undefined) return notify('Просмотр тестового снимка')
  if (pending || !connection || state.status !== 'online') return
  connection.clearError()
  pending = connection.send(command)
  if (pending) {
    app.inert = true
    sheet.close()
  }
}

function manual() {
  const input = el('input', 'input')
  input.type = 'text'
  input.name = 'code'
  input.autocomplete = 'off'
  input.autocapitalize = 'characters'
  input.spellcheck = false
  input.placeholder = 'ABC234'
  input.setAttribute('aria-label', 'Код комнаты')
  const error = el('p', 'hint', '6 латинских букв или цифр')
  error.id = 'code-hint'
  error.setAttribute('aria-live', 'polite')
  input.setAttribute('aria-describedby', error.id)
  function validate(submit = false) {
    const code = normalizeCode(input.value)
    if (input.value !== code) input.value = code
    const reason = codeError(code, !submit)
    const invalid = !!reason
    error.textContent = invalid ? reason : '6 латинских букв или цифр'
    error.classList.toggle('invalid', invalid)
    input.setAttribute('aria-invalid', String(invalid))
    return !reason
  }
  input.oninput = () => validate()
  const submit = el('button', 'primary', 'Войти')
  const form = el('form', 'choices', input, error, submit)
  form.onsubmit = event => {
    event.preventDefault()
    if (validate(true)) send({ type: 'join', code: input.value })
    else input.focus()
  }
  displaySheet('Ввести код', form)
  input.focus()
}

async function copy(text: string, label: string) {
  if (await copyText(text)) {
    sheet.close()
    notify(label + ' скопирован' + (label === 'Ссылка' ? 'а' : ''))
  } else {
    const field = text.includes('\n') ? el('textarea', 'manual-copy') : el('input', 'manual-copy')
    if (field instanceof HTMLTextAreaElement) field.rows = 5
    field.readOnly = true
    field.value = text
    field.setAttribute('aria-label', label)
    displaySheet('Скопируйте вручную', field)
    field.select()
  }
}

function invitation(code: string) {
  const link = inviteLink(bot, code, inviteMode)
  const items: HTMLElement[] = [el('p', '', 'Друзья могут ввести этот код на главном экране.'),
    el('strong', 'room-code', code)]
  if (link) {
    items.push(button('Поделиться в Telegram', () => {
      if (shareInvite(link)) sheet.close()
      else void copy(inviteMessage(link), 'Текст приглашения')
    }, 'primary', 'share'), button('Скопировать приглашение', () => copy(inviteMessage(link), 'Текст приглашения'), 'secondary', 'copy'))
  }
  items.push(button('Скопировать код', () => copy(code, 'Код'), link ? 'plain' : 'primary', 'copy'))
  displaySheet('Позвать друзей', ...items)
}

function back() {
  if (localDuel) return localDuel.back()
  if (sheet.open) return sheet.close()
  if (state.status !== 'online') return
  if (!state.room) {
    ignoredInvite = true
    render(state)
    return
  }
  const during = state.room.phase !== 'lobby' && state.room.phase !== 'finished'
  displaySheet('Выйти из комнаты?',
    el('p', '', during ? 'Вернуться в этот матч после выхода не получится.' : 'Вы покинете комнату ' + state.room.code + '.'),
    button('Остаться', () => sheet.close(), 'primary'),
    button('Выйти', () => send({ type: 'leave' }), 'plain', 'exit'))
}

function hasInvite() {
  return !ignoredInvite && !!state?.startCode && !state.room
}

sheet.onclose = () => {
  if (state.status === 'online') showBack(!!state.room || hasInvite(), !!state.room)
}

function errorMessage(error: NonNullable<View['error']>) {
  if (error === 'NOT_READY' && state.room && canStart(state.room)) {
    return 'Все готовы, но на сервере пока недоступны игры. Попробуйте позже.'
  }
  return messages[error]
}

function enterLocalDuel() {
  if (localDuel || state?.room) return
  sheet.close()
  notice.hidden = true
  cover.hidden = true
  app.inert = false
  app.dataset.phase = 'same-device'
  localDuel = createLocalDuel(() => {
    localDuel = undefined
    render(state)
  })
  app.replaceChildren(localDuel.node)
  setArenaGestureLock(true)
  showBack(true, false)
}

function localEntry() {
  return button('Вдвоём на одном экране', enterLocalDuel, 'duel-entry', 'people')
}

function connectionPanel() {
  const { status, error, room } = state
  if (status === 'replaced') return el('div', 'panel', el('h2', '', 'Игра открыта в другом окне'),
    el('p', '', 'Продолжайте там. Эту вкладку можно закрыть.'))
  if (status === 'denied') return el('div', 'panel', el('h2', '', 'Вход не выполнен'),
    el('p', '', 'Для онлайн-игр открой мини-приложение из Telegram.'), ...(localDuelPreview ? [localEntry()] : []),
    button('Обновить', () => location.reload(), 'plain', 'replay'))
  const panel = el('div', 'panel', el('div', 'spinner'), el('h2', '',
    room ? 'Возвращаемся в игру' : status === 'offline' ? 'Сервер недоступен' : 'Подключаемся…'))
  if (status === 'offline') panel.append(
    el('p', '', 'Проверьте подключение. Пробуем снова автоматически.'),
    button('Повторить сейчас', () => connection?.retry(), 'secondary', 'replay'))
  if (!room && localDuelPreview) panel.append(localEntry())
  return panel
}

function mount() {
  const { selfId, room, startCode } = state
  if (!room) {
    return screens.home(hasInvite() ? startCode : null, {
      create: () => send({ type: 'create', mode: 'arcade' }), classic: () => send({ type: 'create' }),
      manual, help, dismiss: back, local: localDuelPreview ? enterLocalDuel : undefined,
      accept: () => { if (startCode) send({ type: 'join', code: startCode }) },
    })
  }
  switch (room.phase) {
    case 'lobby':
      return screens.lobby(room, selfId, {
        copy: () => copy(room.code, 'Код'), invite: () => invitation(room.code), leave: back, help,
        toggle: () => send({ type: 'ready', value: !room.players.find(p => p.id === selfId)!.ready }),
        start: () => send({ type: 'start' }),
      })
    case 'intro': return screens.intro(room, back)
    case 'playing': {
      const roundId = room.roundId
      if (room.arena) {
        arena = { ...createArena(room, selfId, control => connection?.control(roundId, control)), roundId }
        return screens.playing(room, arena.node, back)
      }
      board = { ...createBoard((task, button) => connection?.press(roundId, task, button)), roundId }
      return screens.playing(room, board.node, back)
    }
    case 'results': return screens.results(room, selfId, back)
    case 'finished': return screens.finished(room, selfId, () => send({ type: 'rematch' }), back)
  }
}

function tick() {
  const room = state?.room
  if (!room || (state.status !== 'online' && demoNow === undefined)) return
  const now = demoNow ?? connection!.now()
  const seconds = clock(room, now)
  const timer = app.querySelector<HTMLElement>('.timer')
  if (!timer || seconds === null) return
  const text = seconds + (room.phase === 'intro' ? '' : ' с')
  if (timer.textContent !== text) timer.textContent = text
  if (room.phase === 'playing' && (arena || board)) {
    const fraction = Math.max(0, Math.min(1, (room.endsAt - now) / (room.endsAt - room.startsAt)))
    app.style.setProperty('--remaining', String(fraction))
    timer.classList.toggle('urgent', seconds <= 5)
    const field = arena ?? board!
    field.node.inert = seconds === 0
  }
}

function render(next: View) {
  const old = state?.room
  const { room, status, error } = next
  pending = false
  state = next
  if (localDuel) return
  const online = status === 'online'
  // Protect before the first touch, not after mounting the arena. A brief
  // reconnect/foreground sync does not end the round or turn gestures back on.
  const upcomingArena = room?.phase === 'intro' || (room?.phase === 'playing' && !!room.arena)
  setArenaGestureLock(upcomingArena && status !== 'denied' && status !== 'replaced')
  if (!online || room?.phase !== old?.phase || room?.code !== old?.code) {
    sheet.close()
    notice.hidden = true
  }
  app.inert = !online
  cover.hidden = online
  if (!online) {
    arena?.release()
    cover.replaceChildren(connectionPanel())
  }
  if (online || (room && demoNow !== undefined)) {
    // While resuming, queued states can arrive before pong unlocks the UI.
    // Compare with the mounted board, not the last incoming state.
    const sameBoard = room?.phase === 'playing' && (arena ?? board)?.roundId === room.roundId
    if (!sameBoard) {
      arena?.destroy()
      arena = undefined
      board = undefined
      app.dataset.phase = room?.phase ?? 'home'
      const screen = mount()
      if (!room || room.phase === 'lobby') {
        // Keep this out of the round controls, and update it independently
        // from game snapshots to avoid remounts on every heartbeat.
        const header = screen.querySelector('header')
        if (header?.lastElementChild) header.lastElementChild.before(connectionQuality)
      }
      app.replaceChildren(screen)
    }
    if (room?.phase === 'playing') {
      if (arena) arena.update(room)
      else board!.update(room.board)
    }
    tick()
  }
  showBack(online && (sheet.open || !!room || hasInvite()), online && !!room)
  if (online && error) {
    if (room) notify(errorMessage(error))
    else displaySheet('Не удалось войти', el('p', '', errorMessage(error)),
      button('Ввести другой код', manual, 'secondary', 'code'),
      button('На главную', () => { sheet.close(); ignoredInvite = true; connection?.clearError() }, 'plain'))
  }
}

async function start() {
  preparePlatform(back)
  if (import.meta.env.DEV && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
    const local = await import('./local.ts')
    const params = new URLSearchParams(location.search)
    const preview = params.get('preview')
    if (preview) {
      const demo = local.preview(preview)
      demoNow = demo.now
      render(demo.view)
      return
    }
    connection = new Connection({ url: 'ws://127.0.0.1:3000/ws', login: local.localLogin(params.get('dev')), roomHint: launchRoomCode(location.search), update: render, network: showRoundTrip })
  } else {
    const initData = getInitData()
    if (!initData) {
      render({ status: 'denied', error: 'AUTH', room: null, selfId: '', startCode: null })
      return
    }
    connection = new Connection({ url: 'wss://' + location.host + '/ws', login: { type: 'auth', initData }, roomHint: launchRoomCode(location.search, location.hash), update: render, network: showRoundTrip })
  }
  render({ status: 'connecting', room: null, error: null, selfId: '', startCode: null })
  connection.connect()
  setInterval(tick, 100)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) connection?.resume() })
  window.addEventListener('online', () => connection?.retry())
  window.addEventListener('pagehide', () => connection?.stop())
  window.addEventListener('pageshow', event => { if (event.persisted) connection?.resume() })
}

start().catch(() => {
  app.replaceChildren(el('section', 'panel', el('h2', '', 'Не удалось открыть игру'),
    button('Обновить', () => location.reload(), 'secondary', 'replay')))
}).finally(platformReady)
