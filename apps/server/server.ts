import { createServer } from 'node:http'
import { loadAssets } from './assets.ts'
import { isLoopback } from './settings.ts'
import { WebSocket, WebSocketServer } from 'ws'
import { clientMessage, type Game } from '../../packages/shared/index.ts'
import { telegramIdentity } from './auth.ts'
import { Party, type Peer } from './party.ts'
import { TELEGRAM_WEBHOOK_PATH, telegramSender, telegramWebhook, type BotMessage } from './telegram-webhook.ts'

export interface Settings {
  development: boolean
  origin: string
  assets?: string
  token: string
  webhookSecret?: string
  webhookMinDate?: number
}

export function createPartyServer(
  settings: Settings,
  games: readonly Game[],
  now = Date.now,
  sendTelegramMessage?: (reply: BotMessage) => Promise<boolean>,
) {
  const { development, origin, token } = settings
  if (!development && !token.trim()) throw new Error('BOT_TOKEN is required')
  if (new URL(origin).origin !== origin || (!development && !origin.startsWith('https://'))) {
    throw new Error('Invalid APP_ORIGIN')
  }
  const party = new Party(games, development)
  const serve = settings.assets && loadAssets(settings.assets)
  const handleTelegram = !development && settings.webhookSecret ? telegramWebhook({
    origin, secret: settings.webhookSecret, now, notBefore: settings.webhookMinDate,
    sendMessage: sendTelegramMessage ?? telegramSender(token),
  }) : undefined
  const http = createServer((req, res) => {
    if (req.url === TELEGRAM_WEBHOOK_PATH && handleTelegram) {
      void handleTelegram(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(500).end()
        else res.end()
      })
    } else if (req.url === '/health' && req.method === 'GET') res.writeHead(200).end('ok')
    else if (serve) serve(req, res)
    else res.writeHead(404).end()
  })
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16_384, perMessageDeflate: false })
  const waiting = new Set<WebSocket>()
  const missed = new Set<WebSocket>()

  http.on('upgrade', (req, socket, head) => {
    const local = isLoopback(req.socket.remoteAddress)
    const source = req.headers.origin
    const allowed = source === origin || (development && source === 'http://localhost:5173')
    if (req.url !== '/ws' || !allowed || (development && !local)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    if (waiting.size >= 32 || sockets.clients.size >= 512) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n')
      return
    }
    sockets.handleUpgrade(req, socket, head, ws => {
      waiting.add(ws)
      const deadline = setTimeout(() => ws.terminate(), 8_000)
      let id: string | undefined
      let budget = 40
      let last = now()
      const peer: Peer = {
        send(message) {
          if (ws.readyState !== WebSocket.OPEN) return
          if (ws.bufferedAmount > 262_144) return ws.terminate()
          ws.send(JSON.stringify(message))
        },
        close() { ws.close(4001, 'Replaced') },
      }
      ws.on('error', () => ws.terminate())
      ws.on('pong', () => missed.delete(ws))
      ws.on('close', () => {
        clearTimeout(deadline)
        waiting.delete(ws)
        missed.delete(ws)
        if (id) party.disconnect(id, peer, now())
      })
      ws.on('message', (data, binary) => {
        if (ws.readyState !== WebSocket.OPEN) return
        const time = now()
        budget = Math.min(40, budget + Math.max(0, time - last) * 0.04)
        last = time
        if (--budget < 0) {
          peer.send({ type: 'error', code: 'RATE_LIMIT' })
          ws.close(4008, 'Rate limit')
          return
        }
        let raw: unknown
        try {
          if (!binary) raw = JSON.parse(data.toString())
        } catch { /* Invalid frames are handled by the schema below. */ }
        const parsed = clientMessage.safeParse(raw)
        if (!parsed.success) {
          peer.send({ type: 'error', code: 'INVALID' })
          if (!id) ws.close(4000)
          return
        }
        const msg = parsed.data
        if (id) {
          if (msg.type === 'auth' || msg.type === 'dev') return peer.send({ type: 'error', code: 'FORBIDDEN' })
          return party.receive(id, peer, msg, time)
        }
        const identity = msg.type === 'dev' && development && local
          ? { id: msg.id, name: msg.name, startCode: null }
          : msg.type === 'auth' && !development
            ? telegramIdentity(msg.initData, token, time) : 'AUTH'
        if (typeof identity === 'string') {
          peer.send({ type: 'error', code: identity })
          ws.close(4003)
          return
        }
        id = identity.id
        waiting.delete(ws)
        clearTimeout(deadline)
        party.connect(identity, peer, time)
      })
    })
  })

  const tick = setInterval(() => party.tick(now()), 40)
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (missed.has(ws)) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) {
        missed.add(ws)
        ws.ping()
      }
    }
  }, 10_000)
  function stop() {
    clearInterval(tick)
    clearInterval(heartbeat)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
    return new Promise<void>(resolve => http.close(() => resolve()))
  }
  return { http, stop, party }
}
