import {
  ERROR_CODES, INTRO_MS, RESULTS_MS, ROUND_MS, ROUNDS,
  clientMessage, serverMessage, type Room, type ClientMessage, type ServerMessage,
} from './index.ts'

// Fixed clock so examples are identical in the browser and in tests.
const now = 1_800_000_000_000
const startsAt = now + INTRO_MS
const endsAt = startsAt + ROUND_MS
const players = ['Лис', 'Кит', 'Сова', 'Ёж'].map((name, i) => ({
  id: `p${i + 1}`, name, ready: true, online: true, total: 0,
}))
const base = { code: 'ABC234', hostId: 'p1', players }
const round = {
  ...base, round: 1, roundId: 'match-1-round-1', game: 'reaction',
  title: 'На лету', rules: 'Найди сумму. Верно +2, ошибка −1.',
  startsAt, endsAt, lastSeq: 0, results: [],
} as const satisfies Omit<Extract<Room, { phase: 'playing' }>, 'phase' | 'board'>

function state(time: number, room: Room | null) {
  return { type: 'state', now: time, room } satisfies ServerMessage
}

const playingRoom = {
  ...round, phase: 'playing',
  board: {
    task: 'q1', prompt: '7 + 8', hint: 'Счёт 0', columns: 2,
    buttons: ['13', '14', '15', '16'].map((label, i) => ({
      id: String(i), label, style: 'normal' as const, disabled: false,
    })),
  },
} satisfies Room

const resultsRoom = {
  ...round, phase: 'results', startsAt: null, endsAt: endsAt + RESULTS_MS,
  board: null, lastSeq: 4,
  players: players.map((player, i) => ({ ...player, total: i })),
  results: [
    { id: 'p4', score: 12, place: 1, earned: 3 },
    { id: 'p3', score: 10, place: 2, earned: 2 },
    { id: 'p2', score: 9, place: 3, earned: 1 },
    { id: 'p1', score: 8, place: 4, earned: 0 },
  ],
} satisfies Room

export const fixtures = {
  welcome: { type: 'welcome', selfId: 'p1', startCode: base.code },
  outside: state(now, null),
  lobby: state(now, {
    ...base, phase: 'lobby', round: 0, roundId: null, game: null, title: '', rules: '',
    startsAt: null, endsAt: null, board: null, lastSeq: 0, results: [],
  }),
  intro: state(now, { ...round, phase: 'intro', board: null }),
  playing: state(startsAt, playingRoom),
  reconnect: state(startsAt + 8_000, {
    ...playingRoom, lastSeq: 1,
    board: { ...playingRoom.board, task: 'q2', prompt: '6 + 10', hint: 'Счёт 2' },
  }),
  results: state(endsAt, resultsRoom),
  tie: state(endsAt, {
    ...resultsRoom,
    players: players.map((p, i) => ({ ...p, total: i < 2 ? 3 : i === 2 ? 1 : 0 })),
    results: [
      { id: 'p1', score: 8, place: 1, earned: 3 },
      { id: 'p2', score: 8, place: 1, earned: 3 },
      { id: 'p3', score: 5, place: 3, earned: 1 },
      { id: 'p4', score: 2, place: 4, earned: 0 },
    ],
  }),
  finished: state(now + ROUNDS * (INTRO_MS + ROUND_MS + RESULTS_MS), {
    ...resultsRoom, phase: 'finished', round: ROUNDS, roundId: 'match-1-round-' + ROUNDS,
    game: 'tower', title: 'Белая ворона', rules: 'Найди отличающийся знак.',
    players: players.map((p, i) => ({ ...p, total: [5, 7, 8, 10][i]! })),
    endsAt: null, lastSeq: 12,
  }),
  pong: { type: 'pong', sentAt: now - 30, now },
} satisfies Record<string, ServerMessage>

export const errors = ERROR_CODES.map(code => ({ type: 'error' as const, code }))
export const examplePress = {
  type: 'press', roundId: playingRoom.roundId, seq: 1, task: playingRoom.board.task, button: '2',
} satisfies ClientMessage
clientMessage.parse(examplePress)

for (const message of [...Object.values(fixtures), ...errors]) serverMessage.parse(message)
