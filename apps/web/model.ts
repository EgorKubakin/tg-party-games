import { MIN_PLAYERS, roomCode, type ErrorCode, type Room } from '../../packages/shared/index.ts'

export const messages = {
  AUTH: 'Не удалось подтвердить вход. Откройте игру из Telegram.',
  EXPIRED: 'Срок входа истёк. Закройте игру и заново откройте её в Telegram.',
  PROTOCOL: 'Не удалось прочитать ответ сервера. Обновите приложение.',
  INVALID: 'Действие устарело. Попробуйте ещё раз на текущем экране.',
  NOT_FOUND: 'Комната не найдена. Проверьте код или попросите новую ссылку.',
  FULL: 'В комнате уже четверо. Попробуйте другую комнату.',
  BUSY: 'Войти сейчас нельзя. Дождитесь следующего матча.',
  FORBIDDEN: 'Это действие вам недоступно. Проверьте, кто сейчас ведущий.',
  NOT_READY: 'Для старта нужны хотя бы два игрока. Все должны быть на связи и нажать «Готов».',
  RATE_LIMIT: 'Слишком много нажатий. Подождите пару секунд.',
} satisfies Record<ErrorCode | 'PROTOCOL', string>

export function normalizeCode(value: string) {
  return value.trim().replace(/[a-z]/g, c => c.toUpperCase())
}

export function codeError(value: string, editing = false) {
  if (value.length > 6) return 'В коде должно быть 6 символов.'
  // Check the typed prefix against the shared alphabet while entering the code.
  if (!roomCode.safeParse(value.padEnd(6, 'A')).success) return 'Только латинские буквы и цифры, кроме I, O, 0 и 1.'
  return editing || value.length === 6 ? '' : 'В коде должно быть 6 символов.'
}

export function canStart(room: Room) {
  return room.phase === 'lobby' && room.players.length >= MIN_PLAYERS &&
    room.players.every(p => p.online && p.ready)
}

export function lobbyHint(room: Room, id: string) {
  if (room.players.length < MIN_PLAYERS) return 'Позовите хотя бы одного друга.'
  if (canStart(room)) return room.hostId === id ? 'Все готовы. Можно начинать!' : 'Все готовы. Ждём старта от ведущего.'
  const missing = room.players.find(p => !p.online)
  if (missing) return 'Ждём подключения · ' + missing.name
  if (!room.players.find(p => p.id === id)?.ready) return 'Нажмите «Готов», когда будете на месте.'
  return 'Ждём готовности · ' + room.players.filter(p => !p.ready).map(p => p.name).join(', ')
}

// Final standings use only server totals. Tied players share a position.
export function standings(players: Room['players']) {
  const sorted = [...players].sort((a, b) => b.total - a.total)
  return sorted.map(player => ({
    player, place: sorted.findIndex(p => p.total === player.total) + 1,
  }))
}

export function clock(room: Room, now: number) {
  const until = room.phase === 'intro' ? room.startsAt : room.endsAt
  return until === null ? null : Math.max(0, Math.ceil((until - now) / 1000))
}
