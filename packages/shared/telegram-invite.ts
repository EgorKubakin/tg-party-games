import { roomCode } from './protocol.ts'

export function botName(value: string): string | null {
  const name = value.trim().replace(/^@/, '')
  return /^[a-z0-9_]{2,29}bot$/i.test(name) ? name : null
}

export function inviteCode(value: string | null | undefined): string | null {
  if (!value) return null
  return roomCode.safeParse(value.replace(/^room_/i, '').replace(/[a-z]/g, c => c.toUpperCase())).data ?? null
}

export function invitePayload(code: string): string {
  return 'room_' + roomCode.parse(code)
}
