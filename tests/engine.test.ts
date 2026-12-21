import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sqlite } from '../api/sqlite.ts'
import { health, poll, extract } from '../api/monitor.ts'
import { cluster, desk, edit, publicData } from '../api/newsroom.ts'
import { feeds } from '../api/feeds.ts'
import { analyze, similarity } from '../api/match.ts'
import { api } from '../api/http.ts'
import { mark } from '../src/availability.ts'
import { iso, one, run } from '../api/store.ts'
const feed = feeds[0]
const ms = Date.now() - 600000
const xml = (domain: string, text = 'Incendio forestal en Valparaíso activa evacuación') =>
  '<rss><channel><item><title>' +
  text +
  '</title><link>' +
  domain +
  '/nota</link><pubDate>' +
  iso(ms) +
  '</pubDate></item></channel></rss>'
const read = (input: RequestInfo | URL) => new URL(String(input))
const fake =
  (callback: (url: URL, init?: RequestInit) => Response) =>
  async (url: RequestInfo | URL, options?: RequestInit) =>
    read(url).pathname === '/robots.txt'
      ? new Response('User-agent: *\nAllow: /')
      : callback(read(url), options)
test('disponibilidad, caché condicional, primera detección y reintentos persistentes', async () => {
  const db = sqlite(':memory:')
  assert.equal((await health(db))[0].status, 'pending')
  const r = await poll(
    db,
    feed,
    fake((u) => new Response(xml(u.origin), { headers: { etag: '"v1"' } })),
  )
  assert.equal(r?.added, 1)
  const first = await one<{ observed: string }>(db, 'SELECT observed FROM items')
  assert.ok(Date.parse(first!.observed) > ms)
  assert.equal(
    await poll(
      db,
      feed,
      fake(() => {
        throw Error('No debe consultar antes de tiempo')
      }),
    ),
    undefined,
  )
  const same = await poll(
    db,
    feed,
    fake((_, init) => {
      assert.equal(new Headers(init?.headers).get('If-None-Match'), '"v1"')
      return new Response(null, { status: 304 })
    }),
    true,
  )
  assert.equal(same?.status, 'unchanged')
  const success = (await health(db))[0].success
  const failure = await poll(
    db,
    feed,
    fake(() => new Response(null, { status: 429, headers: { 'Retry-After': '1800' } })),
    true,
  )
  assert.equal(failure?.status, 'error')
  const h = (await health(db))[0]
  assert.equal(h.success, success)
  assert.equal(h.failures, 1)
  assert.ok(h.interval >= 30)
  const again = await poll(
    db,
    feed,
    fake((u) => new Response(xml(u.origin))),
    true,
  )
  assert.equal(again?.added, 0)
  assert.deepEqual(first, await one(db, 'SELECT observed FROM items'))
  assert.equal((await db.all('SELECT * FROM attempts')).length, 4)
})
test('robots y restricciones HTTP impiden continuar por métodos alternativos', async () => {
  const db = sqlite(':memory:')
  const f = feeds.find((x) => x.alternatives)!
  let hits = 0
  const blocked = await poll(db, f, async () => {
    hits++
    return new Response('User-agent: *\nDisallow: /')
  })
  assert.match(blocked!.err, /robots/)
  assert.equal(hits, 1)
  await run(db, 'DELETE FROM robots')
  await poll(
    db,
    f,
    fake(() => {
      hits++
      return new Response(null, { status: 403 })
    }),
    true,
  )
  assert.equal(hits, 2)
})
test('sitemap de noticias conserva publicación y excluye lastmod, HTML con selector', async () => {
  const db = sqlite(':memory:')
  const f = feeds.find((x) => x.alternatives?.[0].method === 'sitemap')!
  const news = (domain: string) =>
    '<urlset><url><loc>' +
    domain +
    '/a</loc><lastmod>' +
    iso() +
    '</lastmod></url><url><loc>' +
    domain +
    '/b</loc><news:news><news:title>Inundación en Talca</news:title><news:publication_date>' +
    iso(ms) +
    '</news:publication_date></news:news></url></urlset>'
  const result = await poll(
    db,
    f,
    fake((u) =>
      u.pathname.includes('sitemap')
        ? new Response(news(u.origin))
        : new Response('not found', { status: 404 }),
    ),
  )
  assert.equal(result?.added, 1)
  assert.equal((await health(db)).find((a) => a.name === f.name)?.method, 'sitemap')
  const html =
    '<article><h2><a href="/a">Lluvias en Chile</a></h2><time datetime="' + iso(ms) + '"></time></article>'
  assert.equal(extract(f, { method: 'html', url: f.url, selector: 'article' }, html)[0].date, iso(ms))
  assert.throws(() => extract(f, { method: 'html', url: f.url }, html))
})
test('sinónimos con límites de tiempo y territorio', () => {
  const a = analyze('Sismo en Iquique')
  assert.ok(similarity(a, analyze('Temblor en Iquique'), 3) > 0.7)
  assert.equal(similarity(a, analyze('Sismo en Antofagasta'), 1), 0)
  assert.equal(similarity(a, analyze('Temblor en Iquique'), 52), 0)
  assert.equal(analyze('Incendio en Santiago del Estero, Argentina').scope, false)
})
test('dos medios, un hecho, sin atribuir ausencias ante fallos técnicos', async () => {
  const db = sqlite(':memory:')
  await poll(
    db,
    feed,
    fake((u) => new Response(xml(u.origin))),
  )
  await cluster(db)
  assert.equal((await desk(db)).cases.find((r) => r.id.startsWith('direct'))!.status, 'pending')
  await poll(
    db,
    feeds[1],
    fake((u) => new Response(xml(u.origin, 'Fuego forestal en Valparaíso activa evacuación'))),
  )
  await cluster(db)
  const data = await publicData(db),
    story = data.stories.find((r) => r.id === data.cover[0])!
  assert.equal(story.count, 2)
  assert.equal(story.automatic, true)
  assert.equal(mark(story, feeds[2].name, data.channels), 'Pendiente')
  await poll(
    db,
    feeds[2],
    fake(() => new Response(null, { status: 503 })),
  )
  assert.equal(mark(story, feeds[2].name, await health(db)), 'Inaccesible')
  await poll(
    db,
    feeds[2],
    fake((u) => new Response(xml(u.origin, 'Corte eléctrico en Maule'))),
    true,
  )
  assert.equal(mark(story, feeds[2].name, await health(db)), 'Sin detección')
  await poll(
    db,
    feed,
    fake(() => new Response(null, { status: 403 })),
    true,
  )
  assert.equal(mark(story, feed.name, await health(db)), 'Con cobertura')
  assert.equal(await cluster(db), 1)
  assert.equal(await cluster(db), 0)
})
test('administración privada, revisión, corrección de grupos y control de versión', async () => {
  const db = sqlite(':memory:')
  const token = crypto.randomUUID()
  const request = (value: string) =>
    new Request('https://radar.test/api/admin', { headers: { Authorization: 'Bearer ' + value } })
  assert.equal((await api(request('bad'), db, token)).status, 401)
  assert.equal((await api(request(token), db)).status, 401)
  assert.equal((await api(request(token), db, token)).status, 200)
  const e = (await desk(db)).cases[0]
  const update = { ...e, action: 'save', data: { ...e.data, refs: e.data.evidence } }
  await edit(db, update)
  await assert.rejects(edit(db, update))
  assert.equal(
    (await publicData(db)).stories.find((r) => r.id === e.id)!.articles.length,
    e.data.evidence.length,
  )
  await edit(db, { ...update, action: 'pin', ids: ['antofagasta', 'penaflor'] })
  assert.equal((await publicData(db)).cover[0], 'antofagasta')
  assert.equal((await desk(db)).audit.length, 2)
})
test('una fuente oficial localizada se publica como provisional y no cuenta como medio', async () => {
  const db = sqlite(':memory:')
  const f = feeds.find((x) => x.name === 'Minsal')!
  await poll(
    db,
    f,
    fake((u) => new Response(xml(u.origin, 'Alerta sanitaria en Antofagasta'))),
  )
  await cluster(db)
  const data = await publicData(db)
  const story = data.stories.find((s) => s.id === data.cover[0])!
  assert.equal(story.count, 0)
  assert.equal(story.articles[0].official, true)
  assert.equal(story.automatic, true)
  const log = await api(new Request('https://radar.test/api/history'), db)
  assert.equal(((await log.json()) as unknown[]).length, 1)
})
