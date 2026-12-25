import { games } from '../../packages/games/index.ts'
import { GAME_IDS, ROUNDS } from '../../packages/shared/index.ts'
import { createPartyServer } from './server.ts'
import { settings } from './settings.ts'

const config = settings(process.env)
const server = createPartyServer({ ...config, assets: config.development ? undefined : 'apps/web/dist' }, games)
server.http.listen(config.port, config.host, () => {
  console.log(`Listening on ${config.host}:${config.port}/ws`)
  if (config.development) console.log('Local development. Rounds per match:', Math.min(ROUNDS, games.length))
  if (!games.length || (!config.development && games.length < GAME_IDS.length)) {
    console.warn('Match start disabled until games are registered.')
  }
})
process.once('SIGINT', server.stop)
process.once('SIGTERM', server.stop)
