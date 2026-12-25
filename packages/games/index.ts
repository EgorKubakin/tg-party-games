import { catalog, directions, ids, start } from '../../tusa/packages/games/src/index.ts'
import type { ArenaGame } from '../shared/index.ts'

// A finite fallback also ends goal-based games when all participants are idle.
export const games: readonly ArenaGame[] = ids.map(id => {
  const [title, rules, action, seconds] = catalog[id]
  return {
    id, title, action, directions: directions(id),
    rules: id === 'football' ? 'Забей мяч в чужие ворота. Вчетвером играйте 2×2 — 1 и 3 против 2 и 4.' : rules,
    duration: (seconds || (id === 'heat' ? 75 : 60)) * 1000,
    create: (seed, n) => start(id, { seed, n, mode: id === 'football' && n === 4 ? 'teams' : 'solo' }),
  }
})
