import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { edition } from './api/core.ts'
const read = (name: string) => readFileSync('dist/' + name, 'utf8')
const uri = (name: string, type: string) =>
  'data:' + type + ';base64,' + readFileSync('dist/' + name).toString('base64')
const assets = Object.fromEntries(
  readdirSync('dist')
    .filter((n) => /\.(svg|webp)$/.test(n))
    .map((n) => ['/' + n, uri(n, n.endsWith('.svg') ? 'image/svg+xml' : 'image/webp')]),
)
const data = JSON.stringify({ edition: edition(), assets }).replaceAll('<', '\\u003c')
const doc = read('index.html')
  .replace(/<link rel="preload".*?>/, '')
  .replace('/radar.svg', assets['/radar.svg'])
  .replace(
    /<link rel="stylesheet"[^>]+href="\/(.*?)">/,
    (_, file) =>
      '<style>' +
      read(file).replace(
        /url\(["']?\/([^)"']+\.woff2)["']?\)/g,
        (_, font) => 'url(' + uri(font, 'font/woff2') + ')',
      ) +
      '</style>',
  )
  .replace(
    /<script type="module"[^>]+src="\/(.*?)"><\/script>/,
    (_, file) =>
      '<script>window.radarArchive=' +
      data +
      '</script><script type="module">' +
      read(file).replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
mkdirSync('.local', { recursive: true })
writeFileSync(process.argv[2] || '.local/RadarChile.html', doc)
