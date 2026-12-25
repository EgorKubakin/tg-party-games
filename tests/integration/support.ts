import { createHmac } from 'node:crypto'
import { GAME_IDS, type Game } from '../../packages/shared/index.ts'

export const epoch = 1_800_000_000_000
export const token = 'unit-test-only'

export function signed(now: number, id = 123456789) {
  const values = {
    auth_date: String(Math.floor(now / 1000)), start_param: 'ABC234',
    user: JSON.stringify({ first_name: 'Лис + Кит', id }),
  }
  const check = Object.entries(values).map(([k, v]) => k + '=' + v).join('\n')
  const key = createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = createHmac('sha256', key).update(check).digest('hex')
  return new URLSearchParams({ hash, user: values.user, auth_date: values.auth_date,
    start_param: values.start_param }).toString()
}

// A deterministic test double, never imported from the live registry.
export const catalog: Game[] = GAME_IDS.map(id => ({
  id, title: id, rules: 'Нажми',
  start(seed) {
    let count = 0
    return {
      view(ms) {
        return {
          task: String(count), prompt: String(seed % 10), hint: ms < 500 ? 'A' : 'B', columns: 1,
          buttons: [{ id: 'hit', label: String(count), style: 'normal', disabled: false }],
        }
      },
      press(input) {
        if (input.task !== String(count) || input.button !== 'hit') return false
        count++
        return true
      },
      score: () => count,
    }
  },
}))
