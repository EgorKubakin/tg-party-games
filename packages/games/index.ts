import { catalog, directions, ids, start } from '../../tusa/packages/games/src/index.ts'
import type { ArenaGame } from '../shared/index.ts'
import { partyRules } from '../shared/party-rules.ts'

// A finite fallback also ends goal-based games when all participants are idle.
export const games: readonly ArenaGame[] = ids.map(id => {
  const [, , action, seconds] = catalog[id]
  const [title, controls, result] = partyRules[id]
  return {
    id, title, action, directions: directions(id),
    rules: controls + '\n' + result,
    duration: (seconds || (id === 'heat' ? 75 : 60)) * 1000,
    create: (seed, n) => start(id, { seed, n, mode: id === 'football' && n === 4 ? 'teams' : 'solo' }),
  }
})
