export function isLoopback(address?: string) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

export function settings(env: NodeJS.ProcessEnv) {
  const development = env.NODE_ENV === 'development'
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')
  const webhookSecret = development ? undefined : env.TELEGRAM_WEBHOOK_SECRET || undefined
  const minDate = webhookSecret ? env.TELEGRAM_WEBHOOK_MIN_DATE : undefined
  if (minDate && !/^\d{1,12}$/.test(minDate)) throw new Error('Invalid TELEGRAM_WEBHOOK_MIN_DATE')
  return {
    development, port,
    host: development || env.HOST === '127.0.0.1' ? '127.0.0.1' : '0.0.0.0',
    origin: development ? 'http://127.0.0.1:5173' : env.APP_ORIGIN ?? '',
    token: development ? '' : env.BOT_TOKEN ?? '',
    webhookSecret,
    webhookMinDate: minDate ? Number(minDate) : undefined,
  }
}
