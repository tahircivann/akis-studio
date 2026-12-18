// Serves only the compiled site. No npm dependencies, accounts or remote API.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname } from 'node:path'
const root = new URL('./dist/', import.meta.url)
if (!existsSync(new URL('index.html', root))) {
  console.error('Önce npm ci ve npm run build çalıştır.')
  process.exit(1)
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}
const port = Number(process.env.PORT || 4173)
const site = createServer(async (req, res) => {
  const addr = new URL('http://127.0.0.1:' + port)
  if (req.headers.host !== addr.host && req.headers.host !== 'localhost:' + port)
    return res.writeHead(403).end()
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  try {
    const name = req.url.split('?')[0].slice(1) || 'index.html'
    if (!/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes('..') || name.startsWith('/'))
      return res.writeHead(400).end()
    const data = await readFile(new URL(name, root))
    res
      .writeHead(200, {
        'Content-Type': mime[extname(name)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; connect-src 'self' http://127.0.0.1:11434; media-src 'self' blob:; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      })
      .end(data)
  } catch {
    res.writeHead(404).end()
  }
})
site.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? 'Port kullanımda. Önce açık uygulamayı kapat.' : e)
  process.exitCode = 1
})
site.listen(port, '127.0.0.1', () =>
  console.log('Akış Studio → http://127.0.0.1:' + port + '  ·  Durdurmak için Ctrl+C'),
)
