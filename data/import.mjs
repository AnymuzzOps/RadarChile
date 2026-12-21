import { readFileSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import events from './events.json' with { type: 'json' }
const commit = 'd5c78af8a5a833bb1aefe49f7ca329434400604b'
const zip = process.argv[2]
  ? readFileSync(process.argv[2])
  : new Uint8Array(
      await (
        await fetch('https://codeload.github.com/lramirezq/kimun-noticias-chile/zip/' + commit)
      ).arrayBuffer(),
    )
const input = JSON.parse(
  new TextDecoder().decode(unzipSync(zip)['kimun-noticias-chile-' + commit + '/data/news.json']),
)
const edition = {
  commit,
  cut: '2026-12-21T12:47:00-03:00',
  total: input.length,
  media: [...new Set(input.map((x) => x.source))].sort(),
  articles: [...new Set(events.flatMap((x) => x.refs))].map((ref) => {
    const { source, title, link, date } = input[ref]
    return { ref, source, title, link, date }
  }),
}
writeFileSync(new URL('archive.json', import.meta.url), JSON.stringify(edition, null, 2) + '\n')
