import { randomInt } from 'node:crypto'
import { GAME_IDS, type ClientMessage, type Game, type ServerMessage } from '../../packages/shared/index.ts'
import type { Identity } from './auth.ts'
import { MatchRoom } from './room.ts'

export interface Peer {
  send(message: ServerMessage): void
  close(): void
}

interface Session {
  identity: Identity
  peer: Peer
  last?: string
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export class Party {
  private sessions = new Map<string, Session>()
  private rooms = new Map<string, MatchRoom>()
  private membership = new Map<string, MatchRoom>()
  private games: readonly Game[]

  constructor(games: readonly Game[], development: boolean) {
    const ids = new Set(games.map(game => game.id))
    if (ids.size !== games.length || games.some(g => !GAME_IDS.includes(g.id))) {
      throw new Error('Invalid game registry')
    }
    this.games = development || ids.size === GAME_IDS.length ? games : []
  }

  get roomCount() { return this.rooms.size }

  connect(identity: Identity, peer: Peer, now: number) {
    this.sync(identity.id, now)
    const previous = this.sessions.get(identity.id)
    const session = { identity, peer }
    this.sessions.set(identity.id, session)
    if (previous) {
      const current = this.membership.get(identity.id)
      if (current) current.release(current.find(identity.id)!, now)
      previous.peer.close()
    }
    peer.send({ type: 'welcome', selfId: identity.id, startCode: identity.startCode })
    const room = this.membership.get(identity.id)
    if (room) {
      room.reconnect(room.find(identity.id)!)
      this.publish(room, now)
    } else this.outside(session, now)
  }

  disconnect(id: string, peer: Peer, now: number) {
    if (this.sessions.get(id)?.peer !== peer) return
    this.sessions.delete(id)
    const room = this.sync(id, now)
    if (room) {
      room.disconnect(room.find(id)!, now)
      this.publish(room, now)
    }
  }

  private outside(session: Session, now: number) {
    session.last = undefined
    session.peer.send({ type: 'state', now, room: null })
  }

  private uniqueCode() {
    let code: string
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
    } while (this.rooms.has(code))
    return code
  }

  receive(id: string, peer: Peer, msg: ClientMessage, now: number) {
    const session = this.sessions.get(id)
    if (!session || session.peer !== peer) return
    if (msg.type === 'ping') return peer.send({ type: 'pong', sentAt: msg.sentAt, now })
    let room = this.sync(id, now)
    if (msg.type === 'create' || msg.type === 'join') {
      if (room) return peer.send({ type: 'error', code: 'BUSY' })
      if (msg.type === 'create') {
        room = new MatchRoom(this.uniqueCode(), session.identity, msg.mode)
        this.rooms.set(room.code, room)
      } else {
        const target = this.rooms.get(msg.code)
        if (target) this.advance(target, now)
        room = this.rooms.get(msg.code)
        if (!room) return peer.send({ type: 'error', code: 'NOT_FOUND' })
        const error = room.join(session.identity)
        if (error) return peer.send({ type: 'error', code: error })
      }
      this.membership.set(id, room)
    } else if (!room) return peer.send({ type: 'error', code: 'NOT_FOUND' })
    else if (msg.type === 'leave') {
      room.release(room.find(id)!, now)
      room.leave(room.find(id)!)
      this.membership.delete(id)
      this.outside(session, now)
      this.advance(room, now)
    } else {
      const error = room.handle(id, msg, now, this.games)
      if (error) peer.send({ type: 'error', code: error })
    }
    this.publish(room, now)
  }

  private sync(id: string, now: number) {
    const room = this.membership.get(id)
    if (room) this.advance(room, now)
    return this.membership.get(id)
  }

  private advance(room: MatchRoom, now: number) {
    const expired = room.members.filter(p => p.expires <= now)
    room.advance(now)
    for (const p of expired) {
      if (this.membership.get(p.id) === room) this.membership.delete(p.id)
    }
    if (!room.members.some(m => !m.left)) this.rooms.delete(room.code)
  }

  private publish(room: MatchRoom, now: number) {
    for (const m of room.members) {
      if (!m.online || m.left) continue
      const session = this.sessions.get(m.id)
      if (!session) continue
      const snapshot = room.snapshot(m.id, now)
      const json = JSON.stringify(snapshot)
      if (session.last === json) continue
      session.last = json
      session.peer.send({ type: 'state', now, room: snapshot })
    }
  }

  tick(now: number) {
    for (const room of this.rooms.values()) {
      this.advance(room, now)
      this.publish(room, now)
    }
  }
}
