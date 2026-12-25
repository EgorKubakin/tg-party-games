import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'

const mode = process.argv[2]
const server = 'apps/server/index.ts'
const web = 'apps/web/index.html'
const missing = path => {
  console.log(`Ещё не создано приложение с точкой входа ${path}`)
  if (mode !== 'build') process.exitCode = 1
}

if (mode === 'server' || mode === 'build') {
  if (!existsSync(server)) missing(server)
  else if (mode === 'server') {
    const child = spawn(process.execPath, ['--watch', '--import', 'tsx', server], {
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'development' }
    })
    child.on('exit', code => { process.exitCode = code ?? 1 })
  }
}

if (mode === 'web' || mode === 'build') {
  if (!existsSync(web)) missing(web)
  else {
    const vite = await import('vite')
    const config = { root: 'apps/web' }
    if (mode === 'build') await vite.build(config)
    else {
      const dev = await vite.createServer({ ...config, server: { host: '127.0.0.1' } })
      await dev.listen()
      dev.printUrls()
    }
  }
}
