import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test, type TestContext } from 'node:test'
import { createPartyServer } from '../../apps/server/server.ts'
import { settings } from '../../apps/server/settings.ts'
import { TELEGRAM_WEBHOOK_PATH, startReply, telegramSender, type BotMessage } from '../../apps/server/telegram-webhook.ts'

const secret = 'fixture_webhook_key_not_for_real_use'
const token = '100:test_only'
const origin = 'https://party.example'
const update = (text: string, id = 1, type = 'private') => ({
  update_id: id,
  message: { chat: { id: 12345, type }, text, from: { is_bot: false } },
})

test('/start gives a short explanation, a room button and manual recovery', () => {
  const plain = startReply(update('/start'), origin)!
  assert.match(plain.reply.text, /«Ввести код»/)
  assert.deepEqual(plain.reply.reply_markup.inline_keyboard, [[{ text: 'Играть', web_app: { url: origin + '/' } }]])
  const room = startReply(update('/start room_ABC234'), origin)!
  assert.match(room.reply.text, /Код комнаты: ABC234/)
  assert.equal(room.reply.chat_id, 12345)
  assert.deepEqual(room.reply.reply_markup.inline_keyboard, [[{
    text: 'К комнате ABC234', web_app: { url: origin + '/?room=ABC234' },
  }]])
  for (const command of ['/start room_ABC201', '/start https://outside.example?room=ABC234', '/start ABC234 xyz']) {
    const reply = startReply(update(command), origin)!.reply
    assert.match(reply.text, /неверный код/)
    assert.equal(reply.reply_markup.inline_keyboard[0]?.[0]?.web_app.url, origin + '/')
  }
  for (const raw of [update('привет'), update('/starter'), update('/start', 1, 'group'), {
    ...update('/start'), message: { ...update('/start').message, from: { is_bot: true } },
  }]) assert.equal(startReply(raw, origin), null)
})

async function listen(t: TestContext, enabled: boolean, send: (msg: BotMessage) => Promise<boolean>) {
  const config = { development: false, token, origin, webhookSecret: enabled ? secret : undefined }
  const server = createPartyServer(config, [], Date.now, send)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  t.after(() => server.stop())
  const address = server.http.address()
  assert.ok(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}`
  const post = (body: unknown, key = secret) => fetch(base + TELEGRAM_WEBHOOK_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': key },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { base, post }
}

test('disabled webhook has no handler; health remains available', async t => {
  const { base, post } = await listen(t, false, async () => { throw new Error('no bot call expected') })
  assert.equal((await post(update('/start'))).status, 404)
  assert.equal(await (await fetch(base + '/health')).text(), 'ok')
  assert.equal(settings({ NODE_ENV: 'development', TELEGRAM_WEBHOOK_SECRET: secret }).webhookSecret, undefined)
  assert.throws(() => createPartyServer({ development: false, token, origin, webhookSecret: 'short' }, []), /Invalid TELEGRAM_WEBHOOK_SECRET/)
})

test('secure HTTP webhook responds once to concurrent retried update IDs', async t => {
  const messages: BotMessage[] = []
  const { base, post } = await listen(t, true, async reply => {
    messages.push(reply)
    await new Promise(resolve => setTimeout(resolve, 30))
    return true
  })
  assert.equal((await fetch(base + TELEGRAM_WEBHOOK_PATH)).status, 405)
  assert.equal((await post(update('/start'), 'invalid')).status, 403)
  assert.equal((await post('not json')).status, 400)
  assert.equal((await post(JSON.stringify({ oversized: 'x'.repeat(17000) }))).status, 413)
  assert.equal((await post(update('/start', 5, 'group'))).status, 200)
  assert.equal(messages.length, 0)
  const responses = await Promise.all([post(update('/start room_ABC234')), post(update('/start room_ABC234'))])
  assert.deepEqual(responses.map(r => r.status), [200, 200])
  assert.equal((await post(update('/start room_ABC234'))).status, 200)
  assert.equal(messages.length, 1)
  assert.equal(messages[0]?.reply_markup.inline_keyboard[0]?.[0]?.web_app.url, origin + '/?room=ABC234')
})

test('failed delivery returns 502 so Telegram can retry the same update', async t => {
  let calls = 0
  const { post } = await listen(t, true, async () => ++calls > 1)
  assert.equal((await post(update('/start'))).status, 502)
  assert.equal((await post(update('/start'))).status, 200)
  assert.equal((await post(update('/start'))).status, 200)
  assert.equal(calls, 2)
})

test('Bot API sender posts valid JSON, preserves failures, never actually connects in the test', async () => {
  const reply = startReply(update('/start room_ABC234'), origin)!.reply
  const fakeFetch: typeof fetch = async (_url, init) => {
    assert.equal(String(_url), 'https://api.telegram.org/bot100:test_only/sendMessage')
    assert.equal(init?.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(JSON.parse(String(init.body)), reply)
    return Response.json({ ok: true })
  }
  assert.equal(await telegramSender(token, fakeFetch)(reply), true)
  assert.equal(await telegramSender(token, async () => Response.json({ ok: false }, { status: 429 }))(reply), false)
  assert.equal(await telegramSender(token, async () => { throw new Error('Host unavailable') })(reply), false)
})
