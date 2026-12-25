import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog } from '../../tusa/packages/games/src/index.ts'
import { GAME_IDS } from '../shared/index.ts'
import { partyRules } from '../shared/party-rules.ts'
import { games } from './index.ts'

test('all 12 rounds use the same concise rules as the lobby guide', () => {
  assert.deepEqual(Object.keys(partyRules), [...GAME_IDS])
  for (const game of games) {
    const [title, controls, result] = partyRules[game.id]
    assert.equal(title, catalog[game.id][0])
    assert.equal(game.rules, [controls, result].join('\n'))
    // The fallback board also displays the copy in its existing 128-char hint.
    assert.ok(game.rules.length <= 128, title)
    for (const line of [controls, result]) {
      assert.ok(line.length > 10 && line.length <= 110, title)
      assert.ok(!line.includes('\n'), title)
    }
  }
})
