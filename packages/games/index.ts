import { GAME_IDS, type ArenaGame } from '../shared/index.ts'
import { partyRules } from '../shared/party-rules.ts'
import { oneButtonCatalog, startOneButton } from './one-button.ts'

export const games: readonly ArenaGame[] = GAME_IDS.map(id => {
  const { action, seconds } = oneButtonCatalog[id]
  const [title, controls, result] = partyRules[id]
  return {
    id, title, action, directions: false,
    rules: controls + '\n' + result,
    duration: seconds * 1000,
    create: (seed, players) => startOneButton(id, seed, players),
  }
})
