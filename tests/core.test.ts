import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { unique, canonical, edition, score, prepare } from '../api/core.ts'
import { feeds, commands, parseFeed } from '../api/feeds.ts'
import { suggest } from '../api/rank.ts'
import { delta, hour } from '../src/utils.ts'
const sample = edition()
const a = {
  title: 'Corte de agua en Peñaflor',
  date: '2025-03-01T00:00:00.000Z',
  link: 'https://www.cooperativa.cl/nota',
  source: 'Cooperativa',
  official: 0,
}
test('enlaces seguros y duplicados por medio', () => {
  assert.throws(() => canonical('javascript:alert(1)'))
  assert.equal(
    unique([
      a,
      { ...a, link: a.link + '?utm_source=test#hola', title: 'Actualizada' },
      { ...a, source: 'Otro' },
    ]).length,
    2,
  )
})
test('siete casos con evidencia y cinco en portada', () => {
  assert.equal(sample.cover.length, 5)
  assert.equal(sample.stories.length, 7)
  const s = sample.stories[0]
  assert.equal(s.count, 11)
  assert.equal(s.articles.length, 13)
  assert.throws(() => prepare({ ...s, evidence: [-2] }))
  assert.throws(() => prepare({ ...s, scores: [5, 5, 5, 5, 5] }))
  assert.equal(score([4, 4, 4, 4, 4]), 100)
  assert.equal(
    prepare({ ...s, articles: [...s.articles, { ...s.articles[0], source: 'oficial', official: true }] })
      .count,
    s.count,
  )
})
test('el reloj usa Santiago, los intervalos parten de la primera marca', () => {
  const s = sample.stories[0]
  assert.equal(hour(s.articles[0].date), '12:50')
  assert.equal(delta(s, s.articles[0]), 'Inicio')
  assert.equal(delta(s, s.articles.at(-1)!), '+28 h 12 min')
})
test('RSS, fecha con zona, dominio y límites', () => {
  const date = 'Sat, 01 Mar 2025 00:00:00 GMT'
  const xml = (d: string, url: string) =>
    '<rss><channel><item><title><![CDATA[Alerta &amp; salud]]></title><link>' +
    url +
    '</link><pubDate>' +
    d +
    '</pubDate></item></channel></rss>'
  assert.equal(parseFeed(feeds[0], xml(date, a.link))[0].title, 'Alerta & salud')
  assert.throws(() => parseFeed(feeds[0], xml('', a.link)))
  assert.throws(() => parseFeed(feeds[0], xml(date, 'https://otro.cl')))
  assert.throws(() => parseFeed(feeds[0], '<!DOCTYPE bogus>'))
  assert.throws(() => parseFeed(feeds[0], xml(date, a.link), 0))
})
test('API de WordPress y autoría oficial', () => {
  const entries = parseFeed(
    feeds.find((f) => f.json)!,
    JSON.stringify([
      { title: { rendered: 'Aviso' }, date_gmt: '2025-12-10T12:00:00', link: 'https://mma.gob.cl/nota/' },
    ]),
  )
  assert.equal(entries[0].official, 1)
})
test('el agrupador cita un titular del grupo y conserva casos aislados', () => {
  const groups = suggest([
    a,
    { ...a, link: a.link + '2', source: 'Otro', title: 'Anuncian corte de agua en Peñaflor' },
    { ...a, link: a.link + '3', title: 'Lluvias en el sur' },
  ])
  assert.equal(groups.length, 2)
  assert.ok(groups.every((g) => g.items.some((i) => i.link === g.citation && i.title === g.summary)))
})
test('dos lecturas y un fallo no duplican ni borran observaciones', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('schema.sql', 'utf8'))
  for (const [sql, args] of [
    ...commands('rss', [a], ''),
    ...commands('rss', [a], ''),
    ...commands('rss', [], 'Error'),
  ])
    db.prepare(sql).run(...args)
  assert.equal(db.prepare('SELECT * FROM items').all().length, 1)
  assert.equal(db.prepare('SELECT * FROM polls').all().length, 3)
  db.close()
})
import { assist } from '../api/ai.ts'
test('la IA solamente puede elegir referencias de entrada', async () => {
  const rows = [a, { ...a, link: a.link + '/extra', title: 'Corte de agua programado en Peñaflor' }]
  const groups = await assist(rows, async () => '{"grupos":[[1,0]]}')
  assert.equal(groups[0].summary, rows[1].title)
  await assert.rejects(assist(rows, async () => '{"grupos":[[0,4]]}'))
  await assert.rejects(assist(rows, async () => '{"grupos":[[0,0]]}'))
})
