import { roomCode } from '../../packages/shared/index.ts'
import { botName, inviteCode, invitePayload } from '../../packages/shared/telegram-invite.ts'

type Insets = Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>
type Listener = () => void

// Only the parts of the official WebApp bridge used by this client.
interface WebApp {
  initData: string
  platform: string
  colorScheme: 'light' | 'dark'
  viewportHeight: number
  safeAreaInset?: Insets
  contentSafeAreaInset?: Insets
  onEvent(event: string, listener: Listener): void
  isVersionAtLeast?(version: string): boolean
  ready(): void
  expand(): void
  BackButton?: {
    isVisible: boolean
    onClick(listener: Listener): void
    show(): void
    hide(): void
  }
  isVerticalSwipesEnabled?: boolean
  disableVerticalSwipes?(): void
  enableVerticalSwipes?(): void
  isClosingConfirmationEnabled?: boolean
  enableClosingConfirmation?(): void
  disableClosingConfirmation?(): void
  openTelegramLink?(url: string): void
}

function bridge(): WebApp | undefined {
  const host = globalThis.window as Window & { Telegram?: { WebApp?: WebApp } }
  const app = host?.Telegram?.WebApp
  // Loading the SDK in a regular browser creates a placeholder WebApp too.
  return app?.platform === 'unknown' && !app.initData ? undefined : app
}

export function getInitData(): string {
  return bridge()?.initData ?? ''
}

function updateViewport() {
  const app = bridge()
  const root = window.document.documentElement
  if (app?.colorScheme) root.dataset.theme = app.colorScheme
  const height = Math.min(window.visualViewport?.height || window.innerHeight,
    app?.viewportHeight || window.innerHeight)
  if (height > 0) root.style.setProperty('--app-height', `${height}px`)

  // The browser and Telegram can both report the same system inset.
  let verticalInsets = 0
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const system = app?.safeAreaInset?.[side] ?? 0
    const content = app?.contentSafeAreaInset?.[side] ?? 0
    root.style.setProperty(`--safe-${side}`,
      `calc(max(env(safe-area-inset-${side}, 0px), ${system}px) + ${content}px)`)
    if (side === 'top' || side === 'bottom') verticalInsets += system + content
  }
  // Telegram's bottom sheet can shrink without changing the CSS media viewport.
  if (height > 0) root.dataset.viewport = height - verticalInsets < 560 ? 'compact' : 'regular'
}

let registered: WebApp | undefined
let handleBack: Listener

export function preparePlatform(onBack: Listener): void {
  handleBack = onBack
  updateViewport()
  window.addEventListener('resize', updateViewport)
  window.visualViewport?.addEventListener('resize', updateViewport)
  window.document.addEventListener('visibilitychange', refreshVisibleGestureLock)
  window.addEventListener('pageshow', refreshVisibleGestureLock)
  const app = bridge()
  if (!app || app === registered) return
  registered = app
  app.onEvent('themeChanged', updateViewport)
  app.onEvent('viewportChanged', updateViewport)
  if (app.isVersionAtLeast?.('8.0')) {
    app.onEvent('safeAreaChanged', updateViewport)
    app.onEvent('contentSafeAreaChanged', updateViewport)
    app.onEvent('activated', reapplyArenaGestureLock)
  }
  if (app.isVersionAtLeast?.('6.1')) app.BackButton?.onClick(() => handleBack())
}

export function showBack(visible: boolean, inMatch: boolean): void {
  const app = bridge()
  if (!app?.isVersionAtLeast?.('6.1')) return
  const back = app.BackButton
  if (back && back.isVisible !== visible) {
    if (visible) back.show()
    else back.hide()
  }
  if (app.isVersionAtLeast('6.2') && app.isClosingConfirmationEnabled !== inMatch) {
    if (inMatch) app.enableClosingConfirmation?.()
    else app.disableClosingConfirmation?.()
  }
}

// CSS touch-action controls the page, not Telegram's native sheet gesture.
const swipeLocks = new WeakSet<WebApp>()
let arenaGestureLockRequested = false

function syncArenaGestureLock(reapply = false): void {
  const app = bridge()
  if (!app?.isVersionAtLeast?.('7.7') || !app.disableVerticalSwipes || !app.enableVerticalSwipes) return
  const owned = swipeLocks.has(app)
  try {
    if (arenaGestureLockRequested) {
      // Preserve a lock we did not set. Our own native host may need another
      // request after foregrounding, even when the SDK still reports false.
      if (!owned && app.isVerticalSwipesEnabled === false) return
      if (owned && !reapply && app.isVerticalSwipesEnabled !== true) return
      app.disableVerticalSwipes()
      swipeLocks.add(app)
    } else if (owned) {
      app.enableVerticalSwipes()
      swipeLocks.delete(app)
    }
  } catch {
    // Bridge methods can be unavailable in unofficial or partial clients.
    // Do not block the rest of the game; a later foreground event can retry.
  }
}

function reapplyArenaGestureLock(): void {
  if (arenaGestureLockRequested) syncArenaGestureLock(true)
}

function refreshVisibleGestureLock(): void {
  if (!window.document.hidden) reapplyArenaGestureLock()
}

export function setArenaGestureLock(active: boolean): void {
  arenaGestureLockRequested = active
  syncArenaGestureLock()
}

export function platformReady(): void {
  const app = bridge()
  app?.ready()
  app?.expand()
}

type InviteMode = 'bot' | 'main'

export function inviteLink(username: string, code: string, mode: InviteMode = 'main'): string | null {
  const bot = botName(username)
  if (!bot || !roomCode.safeParse(code).success) return null
  return mode === 'bot'
    ? `https://t.me/${bot}?start=${invitePayload(code)}`
    : `https://t.me/${bot}?startapp=${code}`
}

export function launchRoomCode(search: string, hash = ''): string | null {
  const params = new URLSearchParams(search)
  const room = params.getAll('room')
  if (room.length) return room.length === 1 ? inviteCode(room[0]) : null
  // Telegram may provide this launch hint separately from initData. It only
  // fills the room code; the server still verifies initData and room admission.
  const query = params.getAll('tgWebAppStartParam')
  const fallback = query.length ? query : new URLSearchParams(hash.replace(/^#/, '')).getAll('tgWebAppStartParam')
  return fallback.length === 1 ? inviteCode(fallback[0]) : null
}

function inviteText(link: string): string | null {
  try {
    const url = new URL(link)
    const bot = url.pathname.slice(1)
    const mode: InviteMode = url.searchParams.has('start') ? 'bot' : 'main'
    const code = inviteCode(url.searchParams.get(mode === 'bot' ? 'start' : 'startapp'))
    if (!code || inviteLink(bot, code, mode) !== link) return null
    return `Сыграем в PartyDash? Код комнаты: ${code}.\n` +
      (mode === 'bot' ? 'По ссылке нажми «Старт», затем кнопку комнаты. ' : '') +
      'Если ссылка не открылась: открой бота → «Играть» → «Ввести код».'
  } catch { return null }
}

export function inviteMessage(link: string): string {
  const text = inviteText(link)
  return text ? text + '\n' + link : ''
}

export function shareInvite(link: string): boolean {
  const app = bridge()
  // Older clients close the Mini App when opening a Telegram link.
  if (!app?.isVersionAtLeast?.('7.0') || !app.openTelegramLink) return false
  const text = inviteText(link)
  if (!text) return false
  try {
    app.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`)
    return true
  } catch { return false }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await window.navigator.clipboard.writeText(text)
    return true
  } catch {
    // The caller keeps the room code available for manual selection.
    return false
  }
}
