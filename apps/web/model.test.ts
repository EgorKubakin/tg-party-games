import assert from 'node:assert/strict'
import { test } from 'node:test'
import { errors, fixtures } from '../../packages/shared/fixtures.ts'
import { canStart, clock, codeError, lobbyHint, messages, normalizeCode, standings } from './model.ts'

test('every server error and unreadable response has a Russian explanation', () => {
  for (const { code } of errors) assert.match(messages[code], /[а-яё]/i)
  assert.match(messages.FULL, /уже четверо/)
  assert.match(messages.PROTOCOL, /ответ сервера/)
})

test('room codes accept pasted lowercase Latin letters but reject lookalikes and wrong length', () => {
  const code = normalizeCode('  abc234  ')
  assert.equal(code, fixtures.welcome.startCode)
  assert.equal(codeError(code), '')
  assert.equal(codeError('AB2', true), '')
  assert.match(codeError('I', true), /латинские/)
  for (const c of ['I', 'O', '0', '1', 'А']) assert.match(codeError(c + 'BC234'), /латинские/)
  for (const value of ['ABC23', 'ABC2345']) assert.match(codeError(value), /6 символов/)
})

test('start requires a lobby and two or more connected, ready players including the host', () => {
  const lobby = structuredClone(fixtures.lobby.room!)
  lobby.players = lobby.players.slice(0, 2)
  const host = lobby.players[0]!
  const guest = lobby.players[1]!
  assert.ok(canStart(lobby))
  assert.match(lobbyHint(lobby, guest.id), /ведущего/)
  host.ready = false
  assert.ok(!canStart(lobby))
  assert.ok(lobbyHint(lobby, guest.id).includes(host.name))
  host.ready = true
  guest.online = false
  assert.ok(!canStart(lobby))
  assert.ok(lobbyHint(lobby, host.id).includes(guest.name))
  lobby.players.pop()
  assert.ok(!canStart(lobby))
  assert.ok(!canStart(fixtures.playing.room!))
})

test('tied leaders share first place and sorting leaves the server snapshot intact', () => {
  const players = fixtures.tie.room!.players.toReversed()
  const original = players.map(p => p.id)
  const rows = standings(players)
  assert.deepEqual(rows.map(r => r.place), [1, 1, 3, 4])
  assert.deepEqual(rows.map(r => r.player.total), [3, 3, 1, 0])
  assert.deepEqual(players.map(p => p.id), original)
})

test('clock counts to the correct phase boundary and never displays negative seconds', () => {
  const { intro, playing, results, lobby, finished } = fixtures
  assert.equal(clock(intro.room!, intro.now), 5)
  assert.equal(clock(playing.room!, playing.now), 20)
  assert.equal(clock(results.room!, results.now + 4999), 1)
  assert.equal(clock(results.room!, results.now + 5001), 0)
  assert.equal(clock(lobby.room!, lobby.now), null)
  assert.equal(clock(finished.room!, finished.now), null)
})
