import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  copyText, getInitData, inviteLink, inviteMessage, launchRoomCode, platformReady, preparePlatform, setArenaGestureLock, shareInvite, showBack,
} from './telegram.ts'

const link = 'https://t.me/Party_Bot?startapp=ABC234'
const botLink = 'https://t.me/Party_Bot?start=room_ABC234'

function browser(t: TestContext, value: object) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value, configurable: true })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else Reflect.deleteProperty(globalThis, 'window')
  })
}

test('invites contain only a public bot name and an unambiguous room code', () => {
  assert.equal(inviteLink(' @Party_Bot ', 'ABC234'), link)
  for (const name of ['', 'Party', 'https://t.me/Party_Bot', 'a?x=1bot', 'x'.repeat(30) + 'bot']) {
    assert.equal(inviteLink(name, 'ABC234'), null)
  }
  assert.equal(inviteLink('Party_Bot', 'ABC201'), null)
  assert.equal(inviteLink('Party_Bot', 'ABC234&mode=compact'), null)
})

test('bot chat invitation includes the code and manual fallback without Main Mini App settings', () => {
  assert.equal(inviteLink('@Party_Bot', 'ABC234', 'bot'), botLink)
  assert.match(inviteMessage(botLink), /Код комнаты: ABC234/)
  assert.match(inviteMessage(botLink), /«Ввести код»/)
  assert.ok(inviteMessage(botLink).endsWith(botLink))
  assert.equal(inviteMessage('https://outside.example/Party_Bot?start=room_ABC234'), '')
})

test('launch hints accept a single room code or Telegram start hint, never a URL or ambiguous codes', () => {
  assert.equal(launchRoomCode('?room=abc234'), 'ABC234')
  assert.equal(launchRoomCode('?room=ABC234&tgWebAppStartParam=DEF234'), 'ABC234')
  assert.equal(launchRoomCode('?tgWebAppStartParam=room_DEF234'), 'DEF234')
  assert.equal(launchRoomCode('', '#tgWebAppStartParam=ABC234'), 'ABC234')
  for (const search of ['?room=ABC201', '?room=ABC234&room=DEF234', '?room=https%3A%2F%2Fexample.org',
    '?tgWebAppStartParam=ABC234&tgWebAppStartParam=DEF234', '?room=%3Cscript%3E']) {
    assert.equal(launchRoomCode(search), null)
  }
})

test('Telegram receives one encoded share link, older clients fall back to copying', t => {
  let supported = false
  const opened: string[] = []
  const app = {
    isVersionAtLeast: (version: string) => supported || version !== '7.0',
    openTelegramLink: (url: string) => { opened.push(url) },
  }
  browser(t, { Telegram: { WebApp: app } })
  assert.equal(shareInvite(link), false)
  supported = true
  assert.equal(shareInvite('https://example.org/Party_Bot?startapp=ABC234'), false)
  assert.equal(shareInvite(link + '&extra=value'), false)
  assert.equal(shareInvite(link), true)
  assert.equal(opened.length, 1)
  const share = new URL(opened[0]!)
  assert.equal(share.origin + share.pathname, 'https://t.me/share/url')
  assert.equal(share.searchParams.get('url'), link)
  assert.match(share.searchParams.get('text')!, /ABC234/)
  assert.equal(shareInvite(botLink), true)
  const botShare = new URL(opened[1]!)
  assert.equal(botShare.searchParams.get('url'), botLink)
  assert.match(botShare.searchParams.get('text')!, /ABC234/)
  app.openTelegramLink = () => { throw new Error('Unavailable') }
  assert.equal(shareInvite(link), false)
})

test('regular browsers can copy the code or report clipboard denial', async t => {
  let copied = ''
  const clipboard = { writeText: async (value: string) => { copied = value } }
  browser(t, { navigator: { clipboard } })
  assert.equal(getInitData(), '')
  assert.equal(shareInvite(link), false)
  assert.equal(await copyText('ABC234'), true)
  assert.equal(copied, 'ABC234')
  clipboard.writeText = async () => { throw new Error('Permission denied') }
  assert.equal(await copyText(link), false)
})

test('raw launch data, readiness, live insets, theme and native navigation', t => {
  const calls: string[] = []
  const listeners = new Map<string, () => void>()
  const dataset: Record<string, string> = {}
  const styles = new Map<string, string>()
  const app = {
    initData: 'start_param=ABC234&user=%7B%7D&value=a+b%20c',
    viewportHeight: 640, colorScheme: 'dark',
    safeAreaInset: { top: 20 }, contentSafeAreaInset: { top: 14 },
    isVersionAtLeast: () => true,
    onEvent: (name: string, listener: () => void) => listeners.set(name, listener),
    BackButton: {
      isVisible: false,
      onClick: (listener: () => void) => {
        calls.push('bind')
        listeners.set('back', listener)
      },
      show() { this.isVisible = true },
      hide() { this.isVisible = false },
    },
    ready: () => calls.push('ready'), expand: () => calls.push('expand'),
    enableClosingConfirmation: () => calls.push('enable'),
    disableClosingConfirmation: () => calls.push('disable'),
  }
  browser(t, {
    Telegram: { WebApp: app }, innerHeight: 700, addEventListener() {},
    document: { addEventListener() {}, documentElement: { dataset, style: { setProperty: styles.set.bind(styles) } } },
  })
  assert.equal(getInitData(), app.initData)
  preparePlatform(() => calls.push('old'))
  preparePlatform(() => calls.push('back'))
  assert.deepEqual(calls, ['bind'])
  platformReady()
  assert.equal(dataset.theme, 'dark')
  assert.equal(styles.get('--app-height'), '640px')
  app.colorScheme = 'light'
  app.viewportHeight = 460
  app.contentSafeAreaInset.top = 48
  listeners.get('themeChanged')!()
  listeners.get('viewportChanged')!()
  listeners.get('contentSafeAreaChanged')!()
  assert.equal(dataset.theme, 'light')
  assert.equal(styles.get('--app-height'), '460px')
  assert.match(styles.get('--safe-top')!, /20px.*48px/)
  showBack(true, true)
  assert.ok(app.BackButton.isVisible)
  listeners.get('back')!()
  showBack(false, false)
  assert.ok(!app.BackButton.isVisible)
  assert.deepEqual(calls, ['bind', 'ready', 'expand', 'enable', 'back', 'disable'])
})

test('compact layout follows the live Telegram height and insets, not just the browser window', t => {
  const listeners = new Map<string, () => void>()
  const dataset: Record<string, string> = {}
  const styles = new Map<string, string>()
  const app = {
    initData: 'fixture', viewportHeight: 640,
    safeAreaInset: { top: 24, bottom: 20 },
    contentSafeAreaInset: { top: 0 },
    isVersionAtLeast: () => true,
    onEvent: (name: string, listener: () => void) => listeners.set(name, listener),
  }
  const visual = {
    height: 800,
    addEventListener: (name: string, listener: () => void) => listeners.set('visual:' + name, listener),
  }
  browser(t, {
    Telegram: { WebApp: app }, innerHeight: 844, visualViewport: visual, addEventListener() {},
    document: { addEventListener() {}, documentElement: { dataset, style: { setProperty: styles.set.bind(styles) } } },
  })
  preparePlatform(() => {})
  assert.equal(dataset.viewport, 'regular')
  app.contentSafeAreaInset.top = 48
  listeners.get('contentSafeAreaChanged')!()
  assert.equal(dataset.viewport, 'compact')
  assert.match(styles.get('--safe-top')!, /24px.*48px/)

  app.viewportHeight = 370
  listeners.get('viewportChanged')!()
  assert.equal(styles.get('--app-height'), '370px')
  assert.equal(dataset.viewport, 'compact')

  app.viewportHeight = 700
  app.contentSafeAreaInset.top = 0
  listeners.get('viewportChanged')!()
  assert.equal(dataset.viewport, 'regular')
  visual.height = 420
  listeners.get('visual:resize')!()
  assert.equal(styles.get('--app-height'), '420px')
  assert.equal(dataset.viewport, 'compact')
})

test('live arenas disable Telegram vertical swipes once and restore them when the arena ends', t => {
  const calls: string[] = []
  const app = {
    initData: 'fixture',
    isVersionAtLeast: (version: string) => version === '7.7',
    isVerticalSwipesEnabled: true,
    disableVerticalSwipes() { this.isVerticalSwipesEnabled = false; calls.push('lock') },
    enableVerticalSwipes() { this.isVerticalSwipesEnabled = true; calls.push('unlock') },
  }
  browser(t, { Telegram: { WebApp: app } })
  setArenaGestureLock(false) // Lobby
  setArenaGestureLock(true)
  setArenaGestureLock(true) // Frequent snapshots
  assert.equal(app.isVerticalSwipesEnabled, false)
  setArenaGestureLock(false) // Round ended or disconnected
  setArenaGestureLock(false)
  assert.equal(app.isVerticalSwipesEnabled, true)
  setArenaGestureLock(true) // Next round or reconnected
  setArenaGestureLock(false)
  assert.deepEqual(calls, ['lock', 'unlock', 'lock', 'unlock'])
})

test('old, partial and externally disabled Telegram bridges are left untouched', t => {
  const unexpected = () => { throw new Error('Unwanted gesture change') }
  const old = {
    isVersionAtLeast: () => false,
    disableVerticalSwipes: unexpected,
    enableVerticalSwipes: unexpected,
  }
  const host: { Telegram?: { WebApp: object } } = {}
  browser(t, host)
  setArenaGestureLock(true)
  host.Telegram = { WebApp: old }
  setArenaGestureLock(true)
  setArenaGestureLock(false)
  host.Telegram.WebApp = { isVersionAtLeast: () => true, disableVerticalSwipes: unexpected }
  setArenaGestureLock(true)
  host.Telegram.WebApp = { ...old, isVersionAtLeast: () => true, isVerticalSwipesEnabled: false }
  setArenaGestureLock(true)
  setArenaGestureLock(false)
})

test('round lock is renewed after native activation and visibility changes without affecting the lobby', t => {
  const calls: string[] = []
  const events = new Map<string, () => void>()
  const documentEvents = new Map<string, () => void>()
  const windowEvents = new Map<string, () => void>()
  const document = {
    hidden: false,
    addEventListener: (name: string, handler: () => void) => documentEvents.set(name, handler),
    documentElement: { dataset: {}, style: { setProperty() {} } },
  }
  const app = {
    initData: 'fixture',
    isVersionAtLeast: () => true,
    onEvent: (name: string, handler: () => void) => events.set(name, handler),
    isVerticalSwipesEnabled: true,
    disableVerticalSwipes() { this.isVerticalSwipesEnabled = false; calls.push('lock') },
    enableVerticalSwipes() { this.isVerticalSwipesEnabled = true; calls.push('unlock') },
  }
  browser(t, {
    innerHeight: 720, document, Telegram: { WebApp: app },
    addEventListener: (name: string, handler: () => void) => windowEvents.set(name, handler),
  })
  preparePlatform(() => {})
  setArenaGestureLock(true)
  events.get('activated')!() // SDK still reports false, but the host may have resumed native swipes.
  document.hidden = true
  documentEvents.get('visibilitychange')!()
  document.hidden = false
  documentEvents.get('visibilitychange')!()
  windowEvents.get('pageshow')!()
  app.isVerticalSwipesEnabled = true
  setArenaGestureLock(true)
  setArenaGestureLock(true) // Ordinary snapshots should not spam the bridge.
  setArenaGestureLock(false)
  events.get('activated')!()
  documentEvents.get('visibilitychange')!()
  assert.deepEqual(calls, ['lock', 'lock', 'lock', 'lock', 'lock', 'unlock'])
})

test('temporary Telegram bridge failures do not break rendering and the lock can be retried', t => {
  let available = false
  let locks = 0
  let unlocks = 0
  const app = {
    initData: 'fixture',
    isVersionAtLeast: () => true,
    isVerticalSwipesEnabled: true,
    disableVerticalSwipes() {
      if (!available) throw new Error('Native bridge not ready')
      this.isVerticalSwipesEnabled = false
      locks++
    },
    enableVerticalSwipes() { this.isVerticalSwipesEnabled = true; unlocks++ },
  }
  browser(t, { Telegram: { WebApp: app } })
  assert.doesNotThrow(() => setArenaGestureLock(true))
  assert.equal(locks, 0)
  available = true
  setArenaGestureLock(true)
  setArenaGestureLock(true)
  setArenaGestureLock(false)
  assert.equal(locks, 1)
  assert.equal(unlocks, 1)
})
