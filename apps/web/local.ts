import { fixtures } from '../../packages/shared/fixtures.ts'
import type { ClientMessage, Room } from '../../packages/shared/index.ts'
import type { View } from './connection.ts'

export function localLogin(name: string | null): Extract<ClientMessage, { type: 'dev' }> {
  const key = 'party-local-id'
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  // A new tab can inherit sessionStorage from its opener. Reuse only on reload / history.
  const old = entry && ['reload', 'back_forward'].includes(entry.type) && sessionStorage.getItem(key)
  const id = old || crypto.randomUUID()
  sessionStorage.setItem(key, id)
  return { type: 'dev', id, name: name?.trim().slice(0, 64) || 'Игрок ' + id.slice(0, 4) }
}

// Static snapshots are available only on the local Vite server.
export function preview(key: string) {
  const sample = Object.entries(fixtures).find(([name]) => name === key)?.[1]
  const source = sample?.type === 'state' ? sample : fixtures.playing
  let room: Room | null = source.room
  if (key === 'grid' || key === 'lost') {
    const play = fixtures.playing.room
    if (play?.phase !== 'playing') throw new Error('Нет снимка игрового поля')
    room = { ...play, board: { ...play.board, columns: 4, prompt: 'Запомните\nпорядок', hint: 'Смотрите на поле',
      buttons: Array.from({ length: 16 }, (_, i) => ({
        id: String(i), label: String(i + 1), disabled: i === 1,
        style: i === 3 ? 'accent' : i === 5 ? 'muted' : 'normal',
      })),
    } }
  }
  if (key === 'one-button') {
    const play = fixtures.playing.room
    if (play?.phase !== 'playing') throw new Error('Нет снимка игрового поля')
    const players = play.players
    room = {
      ...play,
      title: 'Поймай момент',
      arena: {
        seats: players.map(p => p.id), action: 'Поймать', directions: false, ms: 40,
        scores: players.map((_, i) => i + 1),
        scene: { oneButton: { cue: 'Лови!', tone: 'go', detail: 'Нажми, когда метка в полоске',
          progress: 0.6, target: [0.55, 0.75],
          players: players.map((_, i) => ({ status: i % 2 === 0 ? 'Есть попадание' : '' })),
        } },
      },
    }
  }
  if (key === 'winners') room = { ...fixtures.finished.room!, players: fixtures.tie.room!.players }
  if (key === 'names') room = { ...fixtures.lobby.room!, players: fixtures.lobby.room!.players.map(
    (p, i) => ({ ...p, name: '<Анна и друзья>'.repeat(4), ready: i === 0, online: i !== 2 })) }
  if (key === 'invite') room = null
  const view: View = {
    selfId: fixtures.welcome.selfId, startCode: key === 'invite' ? fixtures.welcome.startCode : null,
    room, status: key === 'lost' ? 'reconnecting' : 'online', error: null,
  }
  return { view, now: source.now }
}
