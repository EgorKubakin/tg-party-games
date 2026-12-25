import { serverMessage, type Control, type ClientMessage, type ErrorCode, type Room, type ServerMessage } from '../../packages/shared/index.ts'

export interface View {
  status: 'connecting' | 'online' | 'reconnecting' | 'offline' | 'replaced' | 'denied'
  selfId: string
  startCode: string | null
  room: Room | null
  error: ErrorCode | 'PROTOCOL' | null
}

type Login = Extract<ClientMessage, { type: 'auth' | 'dev' }>
type Command = Exclude<ClientMessage, { type: 'auth' | 'dev' | 'press' | 'control' | 'ping' }>
interface Options {
  url: string
  login: Login
  update: (view: View) => void
}
interface Session {
  socket: WebSocket
  welcome?: Extract<ServerMessage, { type: 'welcome' }>
  synced: boolean
  ping?: { sentAt: number, start: number }
}

export class Connection {
  private readonly options: Options
  private readonly open: (url: string) => WebSocket
  private view: View = {
    status: 'connecting', selfId: '', startCode: null, room: null, error: null,
  }
  private session?: Session
  private timer?: ReturnType<typeof setTimeout>
  private failures = 0
  private offset = Date.now() - performance.now()
  private seq = 0
  private invitationConsumed = false

  constructor(options: Options, open = (url: string) => new WebSocket(url)) {
    this.options = options
    this.open = open
  }

  private update(changes: Partial<View>) {
    this.view = { ...this.view, ...changes }
    this.options.update(this.view)
  }

  // One deadline at a time: handshake, next heartbeat, pong timeout or retry.
  private schedule(ms: number, action: () => void) {
    clearTimeout(this.timer)
    this.timer = setTimeout(action, ms)
  }

  private detach() {
    clearTimeout(this.timer)
    const old = this.session
    this.session = undefined
    old?.socket.close()
  }

  stop() {
    this.detach()
    if (this.view.status !== 'replaced') this.update({ status: 'offline' })
  }

  private denied(error: View['error']) {
    this.detach()
    this.update({ status: 'denied', error })
  }

  private disconnected() {
    this.detach()
    const wait = Math.min(500 * 2 ** this.failures++, 4000)
    this.schedule(wait, () => this.connect())
    this.update({ status: this.view.room && this.failures < 5 ? 'reconnecting' : 'offline' })
  }

  connect() {
    if (this.session || this.view.status === 'replaced') return
    clearTimeout(this.timer)
    let socket: WebSocket
    try {
      socket = this.open(this.options.url)
    } catch {
      return this.disconnected()
    }
    const session: Session = { socket, synced: false }
    this.session = session
    this.schedule(8000, () => this.disconnected())
    socket.addEventListener('open', () => {
      if (session === this.session) this.write(this.options.login)
    })
    socket.addEventListener('message', event => {
      if (session === this.session) this.receive(session, event.data)
    })
    // A failed browser socket emits close after error. Only close has the code.
    socket.addEventListener('close', event => {
      if (session !== this.session) return
      if (event.code === 4001) {
        this.detach()
        this.update({ status: 'replaced', error: null })
      } else if (event.code === 4003) this.denied('AUTH')
      else if (event.code === 4000) this.denied('INVALID')
      else this.disconnected()
    })
    if (!this.failures) {
      this.update({ status: this.view.selfId ? 'reconnecting' : 'connecting', error: null })
    }
  }

  retry() {
    if (this.view.status === 'replaced' || this.view.status === 'online') return
    this.failures = 0
    this.connect()
  }

  resume() {
    if (this.view.status === 'denied' || this.view.status === 'replaced') return
    if (!this.session) return this.retry()
    // Wait for queued snapshots before re-enabling input. Reopening a live
    // socket on every visibility change would reset readiness in the lobby.
    if (this.view.status === 'online' && this.session.socket.readyState === WebSocket.OPEN) {
      this.update({ status: 'reconnecting' })
      this.ping()
    }
  }

  private ping() {
    if (!this.session) return
    // A visibility event can coincide with a heartbeat in the same millisecond.
    const sentAt = Math.max(Date.now(), (this.session.ping?.sentAt ?? 0) + 1)
    this.session.ping = { sentAt, start: performance.now() }
    this.schedule(4500, () => this.disconnected())
    this.write({ type: 'ping', sentAt })
  }

  // Use a monotonic clock between samples so local calendar changes don't
  // change the remaining time. Only server snapshots change the game phase.
  now() {
    return Math.floor(performance.now() + this.offset)
  }

  private receive(session: Session, frame: unknown) {
    let raw: unknown
    try {
      if (typeof frame !== 'string') return this.denied('PROTOCOL')
      raw = JSON.parse(frame)
    } catch {
      return this.denied('PROTOCOL')
    }
    const parsed = serverMessage.safeParse(raw)
    if (!parsed.success) return this.denied('PROTOCOL')
    const msg = parsed.data
    if (msg.type === 'error') {
      if (msg.code === 'AUTH' || msg.code === 'EXPIRED' || !session.synced) return this.denied(msg.code)
      return this.update({ error: msg.code })
    }
    if (msg.type === 'welcome') {
      if (session.welcome) return this.denied('PROTOCOL')
      session.welcome = msg
      return
    }
    if (!session.welcome) return this.denied('PROTOCOL')
    const time = performance.now()
    if (msg.type === 'pong') {
      if (session.ping?.sentAt !== msg.sentAt) return
      this.offset = msg.now - (time + session.ping.start) / 2
      session.ping = undefined
      this.schedule(5000, () => this.ping())
      if (this.view.status === 'reconnecting') this.update({ status: 'online' })
      return
    }

    const { selfId, startCode } = session.welcome
    const { room } = msg
    if (room && !room.players.some(p => p.id === selfId)) return this.denied('PROTOCOL')
    const first = !session.synced
    // An acknowledgement may lag behind rapid taps. On a fresh socket only
    // the server knows which presses arrived, and unsent input isn't replayed.
    if (first || room?.roundId !== this.view.room?.roundId) this.seq = 0
    this.seq = Math.max(this.seq, room?.lastSeq ?? 0)
    if (room) this.invitationConsumed = true
    if (first) {
      session.synced = true
      this.failures = 0
      this.offset = msg.now - time
    }
    this.update({
      status: first ? 'online' : this.view.status, selfId, room, error: null,
      startCode: this.invitationConsumed ? null : startCode,
    })
    if (first && this.session === session) this.ping()
  }

  private write(message: ClientMessage): boolean {
    const socket = this.session?.socket
    if (socket?.readyState !== WebSocket.OPEN) return false
    try {
      socket.send(JSON.stringify(message))
      return true
    } catch {
      this.disconnected()
      return false
    }
  }

  clearError() {
    if (this.view.error) this.update({ error: null })
  }

  send(message: Command): boolean {
    return this.view.status === 'online' && this.write(message)
  }

  control(roundId: string, input: Control): boolean {
    const { room, status } = this.view
    if (status !== 'online' || room?.phase !== 'playing' || !room.arena ||
        room.roundId !== roundId || this.now() >= room.endsAt) return false
    const seq = this.seq + 1
    if (!this.write({ type: 'control', roundId, seq, ...input })) return false
    this.seq = seq
    return true
  }

  press(roundId: string, task: string, button: string): boolean {
    const { room, status } = this.view
    if (status !== 'online' || room?.phase !== 'playing' || room.roundId !== roundId ||
        room.board.task !== task || this.now() >= room.endsAt ||
        !room.board.buttons.some(b => b.id === button && !b.disabled)) return false
    const seq = this.seq + 1
    if (!this.write({ type: 'press', roundId, task, button, seq })) return false
    this.seq = seq
    return true
  }
}
