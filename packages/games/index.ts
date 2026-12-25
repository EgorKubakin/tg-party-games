import { CLASSIC_GAME_IDS, ARCADE_GAME_IDS, type ArenaGame } from '../shared/index.ts'
import { partyRules } from '../shared/party-rules.ts'
import { oneButtonCatalog, startOneButton } from './one-button.ts'
import { arcadeCatalog, startArcade } from './arcade.ts'

export const classicGames: readonly ArenaGame[] = CLASSIC_GAME_IDS.map(id => {
  const { action, seconds } = oneButtonCatalog[id]
  const [title, controls, result] = partyRules[id]
  return {
    id, title, action, directions: false,
    rules: controls + '\n' + result,
    duration: seconds * 1000,
    create: (seed, players) => startOneButton(id, seed, players),
  }
})
const arcade: ArenaGame[] = ARCADE_GAME_IDS.map(id => {
  const [title, controls, result] = partyRules[id]
  const { action, duration } = arcadeCatalog[id]
  return { id, title, action, duration, directions: false, rules: controls + '\n' + result,
    create: (seed, players) => startArcade(id, seed, players) }
})
export const games: readonly ArenaGame[] = [...classicGames, ...arcade]
