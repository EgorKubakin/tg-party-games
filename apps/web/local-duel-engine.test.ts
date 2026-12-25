import test from 'node:test'
import assert from 'node:assert/strict'
import { LOCAL_GAMES, LocalRound, matchCredits, type Player } from './local-duel-engine.ts'

const scene = (g: LocalRound) => {
  const view = g.view()
  assert.equal(view.id, 'harbor')
  if (view.id !== 'harbor') throw Error('wrong game')
  return view.scene
}
const hockey = (g: LocalRound) => {
  const view = g.view()
  if (view.id !== 'puck') throw Error('wrong game')
  return view.scene
}
test('duel catalog contains three different, finishable rulesets', () => {
  assert.equal(new Set(LOCAL_GAMES.map(g => g.id)).size, 3)
  for (const def of LOCAL_GAMES) {
    const round = new LocalRound(def.id)
    round.advance(100)
    assert.equal(round.elapsed, def.duration)
    assert.equal(round.done, true)
    assert.equal(round.input(0, true), false)
  }
})
test('harbor taps are independent and do not repeat until released', () => {
  const round = new LocalRound('harbor', 19)
  assert.equal(round.input(0, true), true)
  assert.equal(round.input(0, true), false)
  assert.equal(scene(round).racers[0].lane, 1)
  assert.equal(scene(round).racers[1].lane, 0)
  assert.equal(round.input(1, true), true)
  assert.deepEqual(scene(round).racers.map(p => p.lane), [1, 1])
  round.input(0, false)
  round.input(0, true)
  assert.deepEqual(scene(round).racers.map(p => p.lane), [0, 1])
})
test('two boats see identical timed lanes and only the player who dodges scores', () => {
  const round = new LocalRound('harbor', 2)
  round.advance(1)
  const [a, b] = scene(round).barriers
  assert.ok(a && b)
  assert.equal(a.lane, b.lane)
  assert.equal(a.at, b.at)
  const put = (p: Player, lane: Player) => {
    if (scene(round).racers[p].lane !== lane) {
      round.input(p, true); round.input(p, false)
    }
  }
  put(0, a.lane === 0 ? 1 : 0)
  put(1, b.lane)
  round.advance(a.at - round.elapsed + .01)
  assert.deepEqual(round.scores(), [1, 0])
  assert.ok(scene(round).racers[1].hit > round.elapsed)
})
test('catapult simultaneous releases earn points independently', () => {
  const round = new LocalRound('catapult', 0)
  round.input(0, true)
  round.input(1, true)
  round.advance(.5)
  round.input(0, false)
  round.input(1, false)
  assert.deepEqual(round.scores(), [0, 0], 'score only updates when stone lands')
  round.advance(.55)
  assert.deepEqual(round.scores(), [1, 1])
  assert.deepEqual(round.pressed, [false, false])
})
test('catapult does not score a cancel or an overcharged shot', () => {
  const round = new LocalRound('catapult', 0)
  round.input(0, true); round.input(1, true)
  round.advance(.5)
  round.input(0, false, true)
  round.advance(.9)
  round.input(1, false)
  round.advance(.57)
  assert.deepEqual(round.scores(), [0, 0])
})
test('hockey returns the same puck at the opponent and awards the missed goal', () => {
  const round = new LocalRound('puck', 0)
  round.advance(1.63)
  assert.ok(hockey(round).vy > 0)
  round.input(0, true); round.input(0, false)
  round.advance(.13)
  assert.ok(hockey(round).vy < 0, 'same puck reverses toward second player')
  assert.deepEqual(round.scores(), [0, 0])
  round.advance(2.5)
  assert.deepEqual(round.scores(), [1, 0], 'opponent who misses concedes')
})
test('hockey swing cooldown stops spamming; timing too early concedes', () => {
  const round = new LocalRound('puck', 0)
  round.advance(1.05)
  round.input(0, true); round.input(0, false)
  round.advance(.1)
  round.input(0, true); round.input(0, false)
  assert.ok(Math.abs(hockey(round).swings[0] - 1.05) < .001)
  round.advance(1)
  assert.deepEqual(round.scores(), [0, 1])
})
test('match points do not reward raw score from any one game more than another', () => {
  assert.deepEqual(matchCredits([10, 0]), [2, 0])
  assert.deepEqual(matchCredits([1, 99]), [0, 2])
  assert.deepEqual(matchCredits([0, 0]), [1, 1])
})

