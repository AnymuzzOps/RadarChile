import { createServer } from 'node:http'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { canonical, unique } from './api/core.ts'
import { commands, download } from './api/feeds.ts'
import type { Item } from './api/feeds.ts'
import { sqlite } from './api/sqlite.ts'
import { cluster } from './api/newsroom.ts'
import { due, health } from './api/monitor.ts'
import { api } from './api/http.ts'
import { suggest } from './api/rank.ts'
import archive from './data/archive.json' with { type: 'json' }
mkdirSync('.local', { recursive: true })
const db = sqlite(process.env.RADAR_DB || '.local/direct.sqlite')
async function kimun() {
  const bytes = await download(
    'https://codeload.github.com/lramirezq/kimun-noticias-chile/zip/refs/heads/main',
    8000000,
  )
  const file = 'kimun-noticias-chile-main/data/news.json'
  const raw = unzipSync(bytes, { filter: (f) => f.name === file && f.originalSize <= 12000000 })[file]
  const entries = JSON.parse(new TextDecoder().decode(raw))
  const result: Item[] = []
  for (const a of entries.slice(0, 5000)) {
    try {
      if (!archive.media.includes(a.source) || !a.title || !(Date.parse(a.date) <= Date.now())) continue
      result.push({
        title: a.title.slice(0, 400),
        link: canonical(a.link),
        date: new Date(a.date).toISOString(),
        source: a.source,
        official: 0,
      })
    } catch {
      continue
    }
  }
  if (!result.length) throw Error('Archivo sin datos válidos')
  return unique(result)
}

async function sync() {
  await due(db, 20)
  while (await cluster(db, process.env.AUTO_PUBLISH !== 'false')) {}
  console.table(
    (await health(db)).map(({ name, status, error, inserted, next }) => ({
      name,
      status,
      error,
      inserted,
      next,
    })),
  )
}
const mode = process.argv[2]
if (mode === 'sync' && process.argv.includes('--archivo')) {
  const records = await kimun()
  const history = sqlite('.local/historical.sqlite')
  await history.batch(commands('Kimün', records, ''))
  console.log(records.length, 'registros guardados solo en .local/historical.sqlite')
} else if (mode === 'sync') await sync()
else if (mode === 'review') {
  const rows = await db.all<Item>(
    "SELECT * FROM items WHERE channel!='Kimün' ORDER BY date DESC LIMIT 3500",
  )
  writeFileSync('.local/propuestas.json', JSON.stringify(suggest(rows), null, 2))
} else {
  if (process.env.MONITOR !== 'off') {
    let busy = false
    const tick = async () => {
      if (busy) return
      busy = true
      try {
        await due(db)
        await cluster(db, process.env.AUTO_PUBLISH !== 'false')
      } catch (e) {
        console.error('Monitor', e)
      } finally {
        busy = false
      }
    }
    void tick()
    setInterval(tick, 60000).unref()
  }
  const vite =
    mode === 'start'
      ? null
      : await (
          await import('vite')
        ).createServer({
          server: {
            middlewareMode: true,
            fs: {
              deny: [
                '.env',
                '.env.*',
                '*.{crt,pem,key,sqlite,sqlite-*}',
                '**/.local/**',
                '**/.git/**',
                '**/.dev.vars',
                '**/.wrangler/**',
              ],
            },
          },
          appType: 'spa',
        })

  const types: Record<string, string> = {
    html: 'text/html; charset=UTF-8',
    js: 'text/javascript',
    css: 'text/css',
    webp: 'image/webp',
    woff2: 'font/woff2',
    svg: 'image/svg+xml',
  }
  const port = Number(process.env.PORT || 3000)
  createServer(async (req, res) => {
    const path = (req.url || '/').split('?')[0]

    if (path.startsWith('/api/')) {
      try {
        let text = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          text += chunk.toString()
          if (text.length > 120000) {
            res.writeHead(413).end()
            return
          }
        }
        const request = new Request('http://localhost' + req.url, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: req.method === 'POST' ? text : undefined,
        })
        const response = await api(request, db, process.env.ADMIN_TOKEN)
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      } catch (e) {
        console.error(e)
        res.writeHead(500).end()
      }
      return
    }
    if (path === '/admin' || path === '/admin/') req.url = '/'
    if (vite) return vite.middlewares(req, res)
    const asset = req.url === '/' || path === '/' ? '/index.html' : path
    if (/^\/(assets\/)?[a-zA-Z0-9._-]+$/.test(asset) && !asset.includes('..')) {
      try {
        const data = readFileSync('dist' + asset)
        res.setHeader('Content-Type', types[asset.split('.').pop()!] || 'application/octet-stream')
        res.end(data)
        return
      } catch {
        /* 404 */
      }
    }
    res.writeHead(404).end()
  }).listen(port, '0.0.0.0', () => console.log('RadarChile · ' + port))
}
