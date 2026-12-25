import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Control } from '../../packages/shared/index.ts'
import { oneButtonInput, oneButtonScene } from './one-button-model.ts'

test('one-button scene accepts a target and can represent per-player charge', () => {
  const view = oneButtonScene({ oneButton: { cue: 'Держи', tone: 'go', target: [0.5, 0.6], progress: 0.1,
    players: [{ progress: 0.55, score: 2, status: 'В зоне' }], detail: 'Отпусти у полоски' } })
  assert.equal(view?.players?.[0]?.progress, 0.55)
  assert.deepEqual(view?.target, [0.5, 0.6])
  assert.equal(view?.tone, 'go')
})

test('old arena snapshot still works; unintended scene values cannot break the board', () => {
  assert.equal(oneButtonScene({ player: 'legacy' }), undefined)
  assert.equal(oneButtonScene({ oneButton: { cue: false } }), undefined)
  assert.deepEqual(oneButtonScene({ oneButton: { cue: 'Лови', tone: 'unknown', progress: NaN, target: [0.9, 0.2] } }), {
    cue: 'Лови', tone: 'neutral', detail: undefined, progress: undefined, target: undefined, players: undefined,
  })
})

test('a gesture owns the input until it ends, and cancellation sends neutral exactly once', () => {
  const sent: Control[] = [], shown: boolean[] = []
  const input = oneButtonInput(x => sent.push(x), x => shown.push(x))
  assert.equal(input.press(2), true)
  assert.equal(input.press(2), false)
  assert.equal(input.press('Space'), false)
  assert.equal(input.release(5), false)
  input.activate()
  assert.equal(input.release(), true)
  assert.equal(input.release(2), false)
  assert.deepEqual(shown, [true, false])
  assert.deepEqual(sent, [{ x: 0, y: 0, held: true }, { x: 0, y: 0, held: false }])
})

test('virtual accessibility activation and Space both emit a single immediate tap pair', () => {
  const held: boolean[] = []
  const input = oneButtonInput(c => held.push(c.held), () => {})
  input.activate()
  input.press('Space')
  input.release('Space')
  assert.deepEqual(held, [true, false, true, false])
})
