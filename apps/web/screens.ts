import { GAME_IDS, MAX_PLAYERS, ROUNDS, type Room } from '../../packages/shared/index.ts'
import { partyRules } from '../../packages/shared/party-rules.ts'
import { el, button, tool, person, avatar, icon } from './ui.ts'
import { canStart, lobbyHint, standings } from './model.ts'
import hero from './hero.svg'

type Lobby = Extract<Room, { phase: 'lobby' }>
type Results = Extract<Room, { phase: 'results' }>
type Finished = Extract<Room, { phase: 'finished' }>

export function home(invite: string | null, actions: {
  help: () => void, create: () => void, classic: () => void, manual: () => void, accept: () => void, dismiss: () => void, local?: () => void,
}) {
  const logo = el('img', 'hero')
  logo.src = hero
  logo.alt = 'На кнопках'
  const top = el('header', 'bar', el('span', 'live', 'В сети'), tool('Как играть', 'help', actions.help))
  const format = el('p', 'format', el('span', '', icon('people'), '2–4 игрока'),
    el('span', '', icon('clock'), 'Короткие раунды'))
  const choices = invite
    ? [button('Войти в ' + invite, actions.accept, 'primary', 'play'),
      button('На главную', actions.dismiss, 'plain', 'back')]
    : [button('Создать комнату', actions.create, 'primary', 'plus'),
      button('Ввести код', actions.manual, 'secondary', 'code'),
      button('Классический матч', actions.classic, 'plain'),
      ...(actions.local ? [button('Вдвоём на одном экране', actions.local, 'duel-entry', 'people')] : [])]
  return el('section', 'home screen', top,
    el('div', 'splash', el('h1', '', logo), el('h2', '', invite ? 'Вас зовут в игру' : 'Мини-игры на компанию'), format),
    el('div', 'choices', ...choices))
}

export function header(title: string, leave: () => void) {
  return el('header', 'bar', el('h1', '', title), tool('Выйти из комнаты', 'exit', leave))
}

export function lobby(room: Lobby, id: string, actions: {
  copy: () => void, invite: () => void, toggle: () => void, start: () => void, leave: () => void, help: () => void,
}) {
  const me = room.players.find(p => p.id === id)!
  const code = el('strong', 'room-code', room.code)
  code.dataset.code = ''
  const ticket = el('section', 'ticket', el('div', 'bar',
    el('div', '', el('small', 'overline', 'Код комнаты'), code),
    tool('Скопировать код', 'copy', actions.copy)),
    button('Позвать друзей', actions.invite, 'secondary', 'share'))
  const list = el('ul', 'list')
  room.players.forEach((p, i) => {
    const status = !p.online ? 'Не в сети' : p.ready ? 'Готов' : 'Не готов'
    const tag = el('span', 'status', status)
    if (p.online && p.ready) {
      tag.classList.add('ready')
      tag.prepend(icon('check'))
    }
    list.append(el('li', 'row', avatar(i), person(p.name, p.id === id, p.id === room.hostId), tag))
  })
  const hint = el('p', 'hint waiting', lobbyHint(room, id))
  hint.title = hint.textContent ?? ''
  const ready = button(me.ready ? 'Снять готовность' : 'Готов', actions.toggle, me.ready ? 'secondary' : 'primary', 'check')
  ready.setAttribute('aria-pressed', String(me.ready))
  const choices = el('div', 'choices', hint)
  if (room.hostId === id && me.ready) {
    const start = button('Начать', actions.start, 'primary', 'play')
    start.disabled = !canStart(room)
    ready.className = 'plain'
    choices.append(start)
  }
  choices.append(ready)
  const top = el('header', 'bar', el('h1', '', room.mode === 'arcade' ? 'Аркада' : 'Комната'),
    el('div', 'row-tools', tool('Как играть', 'help', actions.help), tool('Выйти из комнаты', 'exit', actions.leave)))
  return el('section', 'screen lobby', top, ticket,
    el('div', 'roster', el('h2', '', 'Игроки ', el('span', 'count', room.players.length + ' / ' + MAX_PLAYERS)), list), choices)
}

function roundLabel(n: number, total: number = ROUNDS) {
  return 'Раунд ' + n + ' из ' + total
}

function ruleLines(controls: string, result: string) {
  return el('div', 'rule-lines',
    el('p', '', el('strong', '', 'Что делать'), controls),
    el('p', '', el('strong', '', 'Как выиграть'), result))
}

export function gameGuide() {
  const guide = el('div', 'game-guide', el('h3', '', 'Правила мини-игр'))
  for (const id of GAME_IDS) {
    const [title, controls, result] = partyRules[id]
    guide.append(el('details', '', el('summary', '', title), ruleLines(controls, result)))
  }
  return guide
}

export function intro(room: Extract<Room, { phase: 'intro' }>, leave: () => void) {
  const [controls = '', result] = room.rules.split('\n')
  const rules = result ? ruleLines(controls, result) : el('p', 'rule', room.rules)
  const timer = el('strong', 'timer')
  return el('section', 'screen round-intro', header(roundLabel(room.round, room.matchRounds), leave),
    el('div', 'intro', el('div', 'start-in', 'Старт через ', timer, ' с'),
      el('h2', 'large', room.title), rules))
}

export function playing(room: Extract<Room, { phase: 'playing' }>, board: HTMLElement, leave: () => void) {
  const title = el('div', 'game-name', el('small', 'overline', roundLabel(room.round, room.matchRounds)), el('h2', '', room.title))
  return el('section', 'screen play', el('header', 'bar', title, el('strong', 'timer'), tool('Выйти из комнаты', 'exit', leave)),
    el('div', 'track', el('div', 'remaining')), board)
}

function rankingRow(room: Room, player: Room['players'][number], self: string, place: number, details: HTMLElement) {
  const row = el('li', 'row rank', el('b', 'place', String(place)),
    avatar(room.players.indexOf(player)), person(player.name, player.id === self), details)
  if (place === 1) row.classList.add('winner')
  return row
}

export function results(room: Results, self: string, leave: () => void) {
  const mine = room.results.find(r => r.id === self)
  const list = el('ol', 'list')
  for (const row of room.results) {
    const player = room.players.find(p => p.id === row.id)!
    list.append(rankingRow(room, player, self, row.place,
      el('div', 'numbers', el('b', '', String(row.score)), el('span', '', '+' + row.earned))))
  }
  const summary = el('section', 'summary',
    el('small', 'overline', room.title),
    el('h2', 'large', mine ? mine.place + '-е место' : 'Итоги раунда'))
  if (mine) summary.append(el('p', '', 'Очки в игре: ' + mine.score + '. В зачёт матча: +' + mine.earned + '.'))
  return el('section', 'screen results', header(roundLabel(room.round, room.matchRounds), leave), summary,
    el('div', 'roster', el('div', 'bar legend', 'Игроки', el('span', '', 'Игра / Матч')), list),
    el('div', 'next', 'Продолжим через ', el('b', 'timer')))
}

export function finished(room: Finished, self: string, again: () => void, leave: () => void) {
  const ranking = standings(room.players)
  const winners = ranking.filter(r => r.place === 1)
  const list = el('ol', 'list')
  for (const { player, place } of ranking) {
    list.append(rankingRow(room, player, self, place, el('strong', 'total', String(player.total))))
  }
  const banner = el('section', 'summary final', icon('crown'),
    el('small', 'overline', winners.length > 1 ? 'Делят победу' : 'Победитель'),
    el('h2', 'champions', winners.map(w => w.player.name).join(' и ')))
  return el('section', 'screen finished', el('h1', 'final-title', 'Финал'), banner,
    el('div', 'roster', el('div', 'bar legend', 'Игроки', el('span', '', 'Всего баллов')), list),
    el('div', 'choices', room.hostId === self ? button('Реванш', again, 'primary', 'replay') :
      el('p', 'hint', 'Ждём, когда ведущий начнёт реванш'), button('Выйти', leave, 'plain', 'exit')))
}
