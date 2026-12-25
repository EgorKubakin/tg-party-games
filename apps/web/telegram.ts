import { roomCode } from '../../packages/shared/index.ts'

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

export function inviteLink(username: string, code: string): string | null {
  const bot = username.trim().replace(/^@/, '')
  if (!/^[a-z0-9_]{2,29}bot$/i.test(bot) || !roomCode.safeParse(code).success) return null
  return `https://t.me/${bot}?startapp=${code}`
}

export function shareInvite(link: string): boolean {
  const app = bridge()
  // Older clients close the Mini App when opening a Telegram link.
  if (!app?.isVersionAtLeast?.('7.0') || !app.openTelegramLink) return false
  try {
    const url = new URL(link)
    const code = url.searchParams.get('startapp')
    if (!code || inviteLink(url.pathname.slice(1), code) !== link) return false
    const text = `Сыграем вместе? Код комнаты — ${code}`
    app.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`)
    return true
  } catch {
    return false
  }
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
