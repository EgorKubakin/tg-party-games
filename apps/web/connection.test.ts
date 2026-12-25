import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { fixtures, examplePress } from '../../packages/shared/fixtures.ts'
import { clientMessage, type ClientMessage } from '../../packages/shared/index.ts'
import { Connection, type View } from './connection.ts'

class Socket extends EventTarget {
  readyState = 0
  sent: ClientMessage[] = []
  open() {
    this.readyState = 1
    this.dispatchEvent(new Event('open'))
  }
  send(text: string) { this.sent.push(clientMessage.parse(JSON.parse(text))) }
  frame(value: unknown) {
    const data = typeof value === 'string' ? value : JSON.stringify(value)
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
  close(code = 1006) {
    if (this.readyState === 3) return
    this.readyState = 3
    this.dispatchEvent(new CloseEvent('close', { code }))
  }
}

function setup(t: TestContext, network?: (roundTripMs: number | null) => void, roomHint?: string) {
  const sockets: Socket[] = []
  let view: View
  const login = { type: 'auth', initData: 'raw=%20+%26' } as const
  const client = new Connection({
    url: 'ws://127.0.0.1:3000/ws', login, update: state => { view = state }, network, roomHint,
  }, () => {
    const socket = new Socket()
    sockets.push(socket)
    return socket as unknown as WebSocket
  })
  t.after(() => client.stop())
  client.connect()
  const socket = sockets[0]!
  socket.open()
  assert.deepEqual(socket.sent, [login])
  return { client, socket, sockets, current: () => view }
}

const { welcome, playing, outside, reconnect, lobby } = fixtures
const { roundId, task, button } = examplePress

test('welcome is not actionable until state, a restored room takes priority over a link', t => {
  const { socket, client, current } = setup(t)
  socket.frame(welcome)
  assert.equal(current().startCode, null)
  assert.equal(client.send({ type: 'join', code: 'ABC234' }), false)
  socket.frame(outside)
  assert.equal(current().startCode, welcome.startCode)
  assert.equal(client.send({ type: 'join', code: 'ABC234' }), true)
  socket.frame(lobby)
  assert.equal(current().startCode, null)
  socket.frame(outside)
  assert.equal(current().startCode, null)
  assert.deepEqual(socket.sent.map(m => m.type), ['auth', 'ping', 'join'])
})

test('bot button fills a code after signed login without automatically moving rooms', t => {
  const { socket, client, current } = setup(t, undefined, 'DEF234')
  socket.frame({ ...welcome, startCode: null })
  assert.equal(current().startCode, null)
  socket.frame(outside)
  assert.equal(current().startCode, 'DEF234')
  assert.equal(socket.sent.some(frame => frame.type === 'join'), false)
  assert.equal(client.send({ type: 'join', code: 'DEF234' }), true)
  socket.frame({ type: 'error', code: 'NOT_FOUND' })
  assert.equal(current().error, 'NOT_FOUND')
  assert.equal(current().startCode, 'DEF234')
  socket.frame(lobby)
  assert.equal(current().startCode, null)
  socket.frame(outside)
  assert.equal(current().startCode, null)
})

test('signed Telegram launch takes priority over an unsigned query hint', t => {
  const { socket, current } = setup(t, undefined, 'DEF234')
  socket.frame(welcome)
  socket.frame(outside)
  assert.equal(current().startCode, welcome.startCode)
})

test('one press per tap, delayed acknowledgement, disabled button, task and round changes', t => {
  const { client, socket, current } = setup(t)
  socket.frame(welcome)
  socket.frame(playing)
  assert.equal(current().startCode, null)
  assert.equal(client.press(roundId, task, button), true)
  assert.equal(client.press(roundId, task, button), true)
  socket.frame(reconnect)
  assert.equal(client.press(roundId, task, button), false)
  assert.equal(client.press(roundId, 'q2', button), true)
  const room = playing.room!
  assert.equal(room.phase, 'playing')
  socket.frame({ ...playing, room: { ...room, roundId: 'new', board: {
    ...room.board, buttons: room.board.buttons.map(b => ({ ...b, disabled: b.id === button })),
  } } })
  assert.equal(client.press('new', task, button), false)
  assert.equal(client.press(roundId, task, '0'), false)
  assert.equal(client.press('new', task, '0'), true)
  assert.deepEqual(socket.sent.slice(2), [
    examplePress, { ...examplePress, seq: 2 }, { ...examplePress, task: 'q2', seq: 3 },
    { ...examplePress, roundId: 'new', button: '0' },
  ])
})

test('reconnect uses lastSeq, ignores late frames and never replays commands', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { client, socket, sockets, current } = setup(t)
  socket.frame(welcome)
  socket.frame(playing)
  client.press(roundId, task, button)
  client.press(roundId, task, button)
  socket.close()
  assert.equal(current().status, 'reconnecting')
  assert.deepEqual(current().room, playing.room)
  assert.equal(client.press(roundId, task, button), false)
  assert.equal(client.send({ type: 'leave' }), false)
  t.mock.timers.tick(500)
  const fresh = sockets[1]!
  fresh.open()
  fresh.frame(welcome)
  assert.equal(client.press(roundId, task, button), false)
  fresh.frame(reconnect)
  socket.frame(outside)
  assert.equal(current().status, 'online')
  assert.deepEqual(current().room, reconnect.room)
  assert.equal(client.press(roundId, 'q2', '0'), true)
  assert.deepEqual(fresh.sent.map(m => m.type), ['auth', 'ping', 'press'])
  assert.deepEqual(fresh.sent[2], { ...examplePress, button: '0', task: 'q2', seq: 2 })
})

test('resume waits for pong and expired input stays blocked without changing phase', t => {
  const { client, socket, current } = setup(t)
  socket.frame(welcome)
  socket.frame(playing)
  const before = socket.sent.at(-1)!
  assert.equal(before.type, 'ping')
  client.resume()
  socket.frame({ type: 'pong', sentAt: before.sentAt, now: playing.now })
  assert.equal(client.press(roundId, task, button), false)
  const ping = socket.sent.at(-1)!
  assert.equal(ping.type, 'ping')
  const deadline = playing.room!.endsAt!
  socket.frame({ type: 'pong', sentAt: ping.sentAt, now: deadline })
  assert.equal(current().status, 'online')
  assert.ok(client.now() >= deadline)
  assert.equal(current().room?.phase, 'playing')
  assert.equal(client.press(roundId, task, button), false)
})

test('lost heartbeat blocks input and retries, stop cancels the reconnect timer', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { client, socket, sockets, current } = setup(t)
  socket.frame(welcome)
  socket.frame(playing)
  t.mock.timers.tick(4500)
  assert.equal(current().status, 'reconnecting')
  assert.equal(client.press(roundId, task, button), false)
  t.mock.timers.tick(500)
  assert.equal(sockets.length, 2)
  t.mock.timers.tick(8000)
  client.stop()
  t.mock.timers.tick(30_000)
  assert.equal(sockets.length, 2)
  assert.equal(current().status, 'offline')
})

test('closed 4001 never reclaims another tab, even on resume or retry', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { client, socket, sockets, current } = setup(t)
  socket.frame(welcome)
  socket.frame(lobby)
  socket.close(4001)
  client.resume()
  client.retry()
  client.connect()
  t.mock.timers.tick(30_000)
  assert.equal(current().status, 'replaced')
  assert.equal(sockets.length, 1)
})

test('recoverable errors can be dismissed, expired login stays denied', t => {
  const { socket, current, client } = setup(t)
  socket.frame(welcome)
  socket.frame(outside)
  socket.frame({ type: 'error', code: 'FULL' })
  assert.equal(current().error, 'FULL')
  assert.equal(current().status, 'online')
  client.clearError()
  assert.equal(current().error, null)
  socket.frame({ type: 'error', code: 'EXPIRED' })
  client.resume()
  assert.equal(current().status, 'denied')
  assert.equal(current().error, 'EXPIRED')
})

test('invalid frames, unknown fields and state before welcome fail closed', t => {
  for (const frame of ['{', { ...welcome, untrusted: true }, playing]) {
    const { client, socket, current } = setup(t)
    socket.frame(frame)
    assert.equal(current().error, 'PROTOCOL')
    assert.equal(client.send({ type: 'create' }), false)
  }
})

test('arena uses the last server sequence and ignores input after disconnect', t => {
  const { socket, client } = setup(t)
  socket.frame(welcome)
  const arena = {
    seats: ['p1','p2','p3','p4'], action: 'Прыжок', directions: true, ms: 10,
    scores: [0,0,0,0], scene: {},
  }
  socket.frame({ ...playing, room: { ...playing.room, arena, lastSeq: 13 } })
  const input = { x: 0.5, y: -0.5, held: true }
  assert.equal(client.control('wrong', input), false)
  assert.equal(client.control(roundId, input), true)
  assert.deepEqual(socket.sent.at(-1), { type: 'control', roundId, seq: 14, ...input })
  socket.close()
  assert.equal(client.control(roundId, input), false)
})

test('network estimate uses authenticated heartbeat, ignores stale replies and clears on disconnect', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let monotonic = 100
  t.mock.method(performance, 'now', () => monotonic)
  t.mock.method(Date, 'now', () => 1_790_000_000_000)
  const estimates: Array<number | null> = []
  const { socket, current } = setup(t, rtt => estimates.push(rtt))
  socket.frame(welcome)
  assert.deepEqual(estimates, [])
  socket.frame(lobby)
  let prev = -1
  for (const ms of [220, 230, 900, 200, 210, 190]) {
    const ping = socket.sent.at(-1)!
    assert.equal(ping.type, 'ping')
    assert.ok(ping.sentAt > prev)
    const before: number = estimates.length
    socket.frame({ type: 'pong', sentAt: ping.sentAt - 1, now: lobby.now })
    assert.equal(estimates.length, before)
    prev = ping.sentAt
    monotonic += ms
    socket.frame({ type: 'pong', sentAt: ping.sentAt, now: lobby.now })
    t.mock.timers.tick(5000)
  }
  assert.deepEqual(estimates, [220, 225, 230, 225, 220, 210])
  assert.equal(current().status, 'online')
  socket.close()
  assert.equal(estimates.at(-1), null)
})

test('network estimate ignores delayed callbacks after a suspended page', t => {
  let monotonic = 0
  t.mock.method(performance, 'now', () => monotonic)
  const estimates: Array<number | null> = []
  const { client, socket } = setup(t, rtt => estimates.push(rtt))
  socket.frame(welcome)
  socket.frame(lobby)
  const ping = socket.sent.at(-1)!
  assert.equal(ping.type, 'ping')
  monotonic = 4501
  socket.frame({ type: 'pong', sentAt: ping.sentAt, now: lobby.now })
  assert.deepEqual(estimates, [])
  client.resume()
  const resumePing = socket.sent.at(-1)!
  assert.equal(resumePing.type, 'ping')
  monotonic += 180
  socket.frame({ type: 'pong', sentAt: resumePing.sentAt, now: lobby.now })
  assert.deepEqual(estimates, [180])
  client.resume()
  assert.deepEqual(estimates, [180, null])
})
