/*
 * Operator-run only. Do not invoke this script during a build or at startup.
 * Put BOT_TOKEN, APP_ORIGIN and (for --apply) TELEGRAM_WEBHOOK_SECRET in a private env file.
 */
const action = process.argv[2] ?? '--check'
const token = process.env.BOT_TOKEN ?? ''
const origin = process.env.APP_ORIGIN ?? ''
const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? ''

async function bot(method, params = {}) {
  const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params), signal: AbortSignal.timeout(12_000),
  })
  const data = await res.json()
  if (!res.ok || data.ok !== true) throw new Error(method + ' failed (HTTP ' + res.status + ')')
  return data.result
}

try {
  if (!['--check', '--apply', '--remove-own'].includes(action)) throw new Error('Use --check, --apply or --remove-own')
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error('Invalid BOT_TOKEN configuration')
  let parsed
  try { parsed = new URL(origin) } catch { throw new Error('Invalid APP_ORIGIN') }
  if (parsed.protocol !== 'https:' || parsed.origin !== origin) throw new Error('Invalid APP_ORIGIN')
  const target = new URL('/telegram/webhook', origin).href
  const info = await bot('getWebhookInfo')
  const state = !info.url ? 'unset' : info.url === target ? 'matches APP_ORIGIN' : 'different endpoint'
  console.log('Webhook:', state, '| queued updates:', Number(info.pending_update_count) || 0)
  if (action === '--apply') {
    if (info.url && info.url !== target) throw new Error('Existing webhook points elsewhere; nothing changed. Confirm the current deployment first.')
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret)) throw new Error('Invalid TELEGRAM_WEBHOOK_SECRET')
    if (await bot('setWebhook', { url: target, secret_token: secret, allowed_updates: ['message'], max_connections: 8 }) !== true)
      throw new Error('Telegram did not accept setWebhook')
    if ((await bot('getWebhookInfo')).url !== target) throw new Error('Telegram accepted change; readback not yet confirmed. Run --check.')
    console.log('Webhook registered and verified.')
  } else if (action === '--remove-own') {
    if (info.url !== target) throw new Error('No matching webhook to remove; nothing changed.')
    if (await bot('deleteWebhook') !== true) throw new Error('Telegram did not accept deleteWebhook')
    if ((await bot('getWebhookInfo')).url) throw new Error('Telegram accepted removal; readback not yet confirmed. Run --check.')
    console.log('Matching webhook removed and verified.')
  }
} catch (error) {
  // Native fetch errors can carry a request URL with the token in error.cause.
  console.error(error instanceof Error && !error.cause && error.name === 'Error' ? error.message : 'Telegram request failed.')
  process.exitCode = 1
}
