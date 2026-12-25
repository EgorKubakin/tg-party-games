import { readFileSync, readdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
}

// Only expose Vite's entry point and compiled assets, never the project directory.
export function loadAssets(root: string) {
  const files = new Map<string, Buffer>()
  files.set('/', readFileSync(join(root, 'index.html')))
  for (const entry of readdirSync(join(root, 'assets'), { withFileTypes: true })) {
    if (entry.isFile() && types[extname(entry.name)]) {
      files.set('/assets/' + entry.name, readFileSync(join(root, 'assets', entry.name)))
    }
  }
  return (req: IncomingMessage, res: ServerResponse) => {
    const path = req.url?.split('?')[0] ?? ''
    const content = files.get(path)
    if (!content || (req.method !== 'GET' && req.method !== 'HEAD')) return res.writeHead(404).end()
    return res.writeHead(200, {
      'Content-Type': types[path === '/' ? '.html' : extname(path)]!,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': path === '/' ? 'no-store' : 'public,max-age=31536000,immutable',
    }).end(req.method === 'HEAD' ? undefined : content)
  }
}
