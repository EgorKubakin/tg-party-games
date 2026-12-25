import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { WebSocket } from 'ws'
import { createPartyServer } from '../../apps/server/server.ts'
import { Connection } from '../../apps/web/connection.ts'
import { settings } from '../../apps/server/settings.ts'
import { MAX_AGE_SECONDS, telegramIdentity } from '../../apps/server/auth.ts'
import {
  INTRO_MS, ROUND_MS, RESULTS_MS, serverMessage, type ServerMessage,
} from '../../packages/shared/index.ts'
import { catalog, epoch, signed, token } from './support.ts'

const prod = { development: false, token, origin: 'https://party.example' }
const dev = settings({ NODE_ENV: 'development' })

test('Telegram verification rejects expired, future, malformed and changed data', () => {
  const data = signed(epoch)
  const valid = telegramIdentity(data, token, epoch)
  assert.ok(typeof valid === 'object')
  assert.equal(valid.startCode, 'ABC234')
  assert.equal(valid.name, 'Лис + Кит')
  assert.notEqual(valid.id, '123456789')
  assert.equal(telegramIdentity(data, token, epoch + 1000 * (MAX_AGE_SECONDS + 1)), 'EXPIRED')
  assert.equal(telegramIdentity(data, token, epoch - 31_000), 'EXPIRED')
  for (const raw of [data + '&user=x', data.replace('ABC234', 'ABC235'), '', signed(epoch, -1)]) {
    assert.equal(telegramIdentity(raw, token, epoch), 'AUTH')
  }
  assert.equal(telegramIdentity(data, 'different', epoch), 'AUTH')
  assert.throws(() => createPartyServer(settings({}), catalog), /BOT_TOKEN/)
  assert.throws(() => createPartyServer({ ...prod, origin: 'http://example.org' }, catalog), /APP_ORIGIN/)
})

async function listen(t: TestContext, development: boolean) {
  let clock = epoch
  const config = development ? dev : prod
  const server = createPartyServer(config, catalog.slice(0, development ? 1 : catalog.length), () => clock)
  t.after(() => server.stop())
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  assert.ok(address && typeof address !== 'string')
  const url = `ws://127.0.0.1:${address.port}/ws`
  async function connect(origin = config.origin) {
    const ws = new WebSocket(url, { origin })
    const messages: ServerMessage[] = []
    let notify: (() => void) | undefined
    ws.on('message', data => {
      messages.push(serverMessage.parse(JSON.parse(data.toString())))
      notify?.()
    })
    await once(ws, 'open')
    t.after(() => ws.terminate())
    async function read<T extends ServerMessage['type']>(type: T) {
      if (!messages.length) await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Missing ' + type)), 2000)
        notify = () => { clearTimeout(timer); resolve() }
      })
      const msg = messages.shift()
      assert.equal(msg?.type, type)
      return msg as Extract<ServerMessage, { type: T }>
    }
    function send(data: unknown) { ws.send(JSON.stringify(data)) }
    async function state() {
      const room = (await read('state')).room
      assert.ok(room)
      return room
    }
    async function login(id: string) {
      send({ type: 'dev', id, name: id })
      await read('welcome')
      assert.equal((await read('state')).room, null)
    }
    return { ws, send, read, login, state }
  }
  return {
    connect, url, advance(ms: number) { clock += ms; server.party.tick(clock) },
  }
}

test('two actual WebSockets complete a short local match and rematch', async t => {
  const { connect, advance } = await listen(t, true)
  const a = await connect()
  const b = await connect()
  await a.login('p1')
  await b.login('p2')
  a.send({ type: 'create' })
  const code = (await a.state()).code
  b.send({ type: 'join', code })
  for (const client of [a, b]) assert.equal((await client.state()).players.length, 2)
  for (const player of [a, b]) {
    player.send({ type: 'ready', value: true })
    await Promise.all([a.state(), b.state()])
  }
  a.send({ type: 'start' })
  for (const client of [a, b]) assert.equal((await client.state()).phase, 'intro')
  advance(INTRO_MS)
  const playing = await a.state()
  assert.deepEqual(playing.board, (await b.state()).board)
  const action = { type: 'press', task: '0', button: 'hit', seq: 1, roundId: playing.roundId }
  a.send({ ...action, score: 100 })
  assert.equal((await a.read('error')).code, 'INVALID')
  a.send(action)
  assert.equal((await a.state()).lastSeq, 1)
  advance(ROUND_MS)
  const results = await b.state()
  assert.deepEqual(results.results, (await a.state()).results)
  assert.deepEqual(results.results.map(r => r.score), [1, 0])
  advance(RESULTS_MS)
  for (const client of [a, b]) assert.equal((await client.state()).phase, 'finished')
  a.send({ type: 'rematch' })
  for (const client of [a, b]) assert.equal((await client.state()).phase, 'lobby')
})

test('production requires trusted origin and signed login, no dev mode', async t => {
  const { connect } = await listen(t, false)
  await assert.rejects(connect('https://unrelated.example'), /403/)
  const pingOnly = await connect()
  pingOnly.send({ type: 'ping', sentAt: epoch })
  assert.equal((await pingOnly.read('error')).code, 'AUTH')
  const guest = await connect()
  guest.send({ type: 'dev', id: 'visitor', name: 'visitor' })
  assert.equal((await guest.read('error')).code, 'AUTH')
  const expired = await connect()
  expired.send({ type: 'auth', initData: signed(epoch - 7200_000) })
  assert.equal((await expired.read('error')).code, 'EXPIRED')
  const a = await connect()
  a.send({ type: 'auth', initData: signed(epoch) })
  const welcome = await a.read('welcome')
  assert.equal(welcome.startCode, 'ABC234')
  await a.read('state')
  a.send({ type: 'create' })
  const room = await a.state()
  assert.equal(room.hostId, welcome.selfId)
  assert.ok(!JSON.stringify(room).includes('123456789'))
  const replaced = once(a.ws, 'close')
  const b = await connect()
  b.send({ type: 'auth', initData: signed(epoch) })
  assert.deepEqual(await b.read('welcome'), welcome)
  assert.equal((await b.state()).code, room.code)
  assert.equal((await replaced)[0], 4001)
  b.send({ type: 'ping', sentAt: epoch })
  const pong = await b.read('pong')
  assert.equal(pong.sentAt, epoch)
  assert.equal(pong.now, epoch)
})

test('frames are size limited and excessive commands trigger rate limiting', async t => {
  const { connect } = await listen(t, true)
  const a = await connect()
  const closed = once(a.ws, 'close')
  a.ws.send('x'.repeat(17000))
  assert.equal((await closed)[0], 1009)
  const b = await connect()
  await b.login('p2')
  for (let i = 0; i < 40; i++) b.send({ type: 'ping', sentAt: 0 })
  for (let i = 0; i < 39; i++) await b.read('pong')
  assert.equal((await b.read('error')).code, 'RATE_LIMIT')
})

test('the browser connection reports real authenticated WebSocket RTT without room or extra frames', async t => {
  const { url } = await listen(t, true)
  let socket: WebSocket | undefined
  let settled: (ms: number) => void = () => {}
  let online = false
  let sampleCount = 0
  const estimate = new Promise<number>(resolve => { settled = resolve })
  const client = new Connection({
    url,
    login: { type: 'dev', id: 'net-probe', name: 'Тест' },
    update: view => { online = view.status === 'online' },
    network: rtt => {
      if (rtt !== null) {
        sampleCount++
        settled(rtt)
      }
    },
  }, addr => {
    socket = new WebSocket(addr, { origin: dev.origin })
    return socket as unknown as globalThis.WebSocket
  })
  t.after(() => { client.stop(); socket?.terminate() })
  const guard = setTimeout(() => settled(-1), 2000)
  t.after(() => clearTimeout(guard))
  client.connect()
  const rtt = await estimate
  assert.ok(rtt >= 0 && rtt < 2000, 'heartbeat returned a bounded estimate')
  assert.equal(online, true)
  assert.equal(sampleCount, 1)
})
