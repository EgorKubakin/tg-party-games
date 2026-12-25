import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { inviteCode } from '../../packages/shared/telegram-invite.ts'

export const TELEGRAM_WEBHOOK_PATH = '/telegram/webhook'
const MAX_MESSAGE_AGE_SECONDS = 600
const MAX_FUTURE_SKEW_SECONDS = 30

export interface BotMessage {
  chat_id: number
  text: string
  reply_markup: { inline_keyboard: { text: string, web_app: { url: string } }[][] }
}

const updateMessage = z.object({
  update_id: z.int().nonnegative(),
  message: z.object({
    chat: z.object({ id: z.int().positive(), type: z.literal('private') }),
    text: z.string().max(4096),
    date: z.int().positive(),
    from: z.object({ is_bot: z.boolean() }).optional(),
  }),
})

export function startReply(update: unknown, origin: string): { updateId: number, messageDate: number, reply: BotMessage } | null {
  const parsed = updateMessage.safeParse(update)
  if (!parsed.success) return null
  const { update_id, message } = parsed.data
  if (message.from?.is_bot) return null
  const command = /^\/start(?:@[A-Za-z0-9_]{5,32})?(?:[ \t]+(.+))?$/i.exec(message.text.trim())
  if (!command) return null
  const payload = command[1]
  const code = inviteCode(payload)
  const url = new URL('/', origin)
  let text = 'Привет! Это PartyDash. Нажми «Играть», чтобы создать комнату, или выбери «Ввести код», если тебя позвали друзья.'
  let button = 'Играть'
  if (code) {
    url.searchParams.set('room', code)
    button = 'К комнате ' + code
    text = 'Тебя зовут в PartyDash! Код комнаты: ' + code + '.\nНажми кнопку ниже и подтверди вход. Если приглашение не открылось, нажми «Играть» в меню бота → «Ввести код».'
  } else if (payload) {
    text = 'В приглашении неверный код. Попроси друзей прислать новую ссылку или нажми «Играть» → «Ввести код».'
  }
  return {
    updateId: update_id, messageDate: message.date,
    reply: {
      chat_id: message.chat.id, text,
      reply_markup: { inline_keyboard: [[{ text: button, web_app: { url: url.href } }]] },
    },
  }
}

export function validWebhookSecret(secret: string): boolean {
  return /^[A-Za-z0-9_-]{32,256}$/.test(secret)
}

function webhookAuthorized(value: string | string[] | undefined, secret: Buffer): boolean {
  if (typeof value !== 'string') return false
  const actual = Buffer.from(value)
  return actual.length === secret.length && timingSafeEqual(secret, actual)
}

const MAX_BODY_BYTES = 16_384

function readUpdate(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= MAX_BODY_BYTES) chunks.push(chunk)
      else {
        chunks.length = 0
        reject(413)
      }
    })
    req.on('end', () => {
      if (size > MAX_BODY_BYTES) return
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch { reject(400) }
    })
    req.on('aborted', () => reject(400))
    req.on('error', () => reject(400))
  })
}

export function telegramSender(token: string, fetcher: typeof fetch = fetch) {
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error('Invalid bot token configuration')
  return async (reply: BotMessage): Promise<boolean> => {
    try {
      const response = await fetcher('https://api.telegram.org/bot' + token + '/sendMessage', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reply),
        signal: AbortSignal.timeout(7000),
      })
      const data: unknown = await response.json()
      if (!data || typeof data !== 'object') return false
      if (response.ok && 'ok' in data && data.ok === true) return true
      // A blocked/deactivated private chat will never accept this reply.
      // Acknowledge this one update, but keep retries for network/429/5xx failures.
      return response.status === 403 && 'error_code' in data && data.error_code === 403 &&
        'description' in data && typeof data.description === 'string' &&
        /bot was blocked by the user|user is deactivated/i.test(data.description)
    } catch { return false } // Never log a request URL containing a bot token.
  }
}

export function telegramWebhook(config: {
  origin: string,
  secret: string,
  now?: () => number,
  notBefore?: number,
  sendMessage: (reply: BotMessage) => Promise<boolean>,
}) {
  if (!validWebhookSecret(config.secret)) throw new Error('Invalid TELEGRAM_WEBHOOK_SECRET')
  const notBefore = config.notBefore ?? 0
  if (!Number.isSafeInteger(notBefore) || notBefore < 0) throw new Error('Invalid TELEGRAM_WEBHOOK_MIN_DATE')
  const now = config.now ?? Date.now
  const secret = Buffer.from(config.secret)
  const inFlight = new Map<number, Promise<boolean>>()
  const done = new Set<number>()

  return async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end()
    if (!webhookAuthorized(req.headers['x-telegram-bot-api-secret-token'], secret)) {
      return res.writeHead(403).end()
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
      return res.writeHead(415).end()
    }
    if (Number(req.headers['content-length']) > MAX_BODY_BYTES) return res.writeHead(413).end()
    let update: unknown
    try { update = await readUpdate(req) }
    catch (error) { return res.writeHead(error === 413 ? 413 : 400).end() }
    const result = startReply(update, config.origin)
    if (!result || done.has(result.updateId)) return res.writeHead(200).end()
    const current = Math.floor(now() / 1000)
    if (result.messageDate < Math.max(notBefore, current - MAX_MESSAGE_AGE_SECONDS) ||
        result.messageDate > current + MAX_FUTURE_SKEW_SECONDS) {
      // Acknowledge stale queued commands without replying in Telegram.
      return res.writeHead(200).end()
    }
    let sending = inFlight.get(result.updateId)
    if (!sending) {
      if (inFlight.size >= 16) return res.writeHead(503).end()
      sending = Promise.resolve().then(() => config.sendMessage(result.reply)).catch(() => false)
      inFlight.set(result.updateId, sending)
    }
    const delivered = await sending
    inFlight.delete(result.updateId)
    if (!delivered) return res.writeHead(502).end()
    if (!done.has(result.updateId)) {
      if (done.size >= 1024) done.delete(done.values().next().value!)
      done.add(result.updateId)
    }
    return res.writeHead(200).end()
  }
}
