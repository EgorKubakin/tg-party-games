import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { roomCode } from '../../packages/shared/index.ts'

const person = z.object({ id: z.int().positive(), first_name: z.string().trim().min(1) })
export const MAX_AGE_SECONDS = 3600

export interface Identity {
  id: string
  name: string
  startCode: string | null
}

export function telegramIdentity(raw: string, token: string, now: number): Identity | 'AUTH' | 'EXPIRED' {
  const params = new URLSearchParams(raw)
  if (!token || new Set(params.keys()).size !== params.size) return 'AUTH'
  const hash = params.get('hash')
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return 'AUTH'
  params.delete('hash')
  params.sort()
  const check = [...params].map(([key, value]) => `${key}=${value}`).join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(token).digest()
  const expected = createHmac('sha256', secret).update(check).digest()
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return 'AUTH'

  const date = params.get('auth_date')
  if (!date || !/^\d{1,12}$/.test(date)) return 'AUTH'
  const age = Math.floor(now / 1000) - Number(date)
  if (age < -30 || age > MAX_AGE_SECONDS) return 'EXPIRED'
  let user: unknown
  try {
    user = JSON.parse(params.get('user') ?? '')
  } catch {
    return 'AUTH'
  }
  const parsed = person.safeParse(user)
  if (!parsed.success) return 'AUTH'
  return {
    id: createHmac('sha256', token).update(`player:${parsed.data.id}`).digest('hex'),
    name: parsed.data.first_name.slice(0, 64),
    startCode: roomCode.safeParse(params.get('start_param')).data ?? null,
  }
}
