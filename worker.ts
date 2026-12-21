import { api } from './api/http.ts'
import { cloud } from './api/store.ts'
import { cluster } from './api/newsroom.ts'
import { due } from './api/monitor.ts'

import type { Item } from './api/feeds.ts'
import { assist } from './api/ai.ts'
type Env = { DB: D1Database; ASSETS: Fetcher; AI?: Ai; ADMIN_TOKEN?: string; AUTO_PUBLISH?: string }

async function review(env: Env) {
  const { results } = await env.DB.prepare('SELECT * FROM items WHERE date>=? ORDER BY date DESC LIMIT 40')
    .bind(new Date(Date.now() - 48 * 3600000).toISOString())
    .all<Item>()
  if (!results.length) return
  const model = '@cf/meta/llama-3.1-8b-instruct-fast'
  const ai = env.AI
  const ask = ai
    ? async (prompt: string) => {
        const result = await ai.run(model, {
          messages: [{ role: 'user', content: prompt }],
          temperature: 0,
          max_tokens: 600,
        })
        if (!('response' in result) || typeof result.response !== 'string')
          throw Error('Respuesta de IA vacía')
        return result.response
      }
    : undefined
  let engine = ask ? model : 'tf-idf'
  const groups = await assist(results, ask).catch(async () => {
    engine = 'tf-idf (falló IA)'
    return assist(results)
  })
  const proposals = groups.map((g) => ({
    summary: g.summary,
    citation: g.citation,
    ids: g.items.map((i) => (i as Item & { id: number }).id),
  }))
  await env.DB.prepare('INSERT INTO reviews(at,model,proposals) VALUES(?,?,?)')
    .bind(new Date().toISOString(), engine, JSON.stringify(proposals))
    .run()
}
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const path = new URL(req.url).pathname
    if (req.method === 'GET' && ['/api/edition', '/api/health'].includes(path)) {
      const cacheKey = new Request(new URL(path, req.url))
      const cache = await caches.open('radar-v1')
      const stored = await cache.match(cacheKey)
      if (stored) return stored
      const response = await api(req, cloud(env.DB))
      ctx.waitUntil(cache.put(cacheKey, response.clone()))
      return response
    }
    if (path.startsWith('/api/')) return api(req, cloud(env.DB), env.ADMIN_TOKEN)
    if (path === '/admin' || path === '/admin/') return env.ASSETS.fetch(new Request(new URL('/', req.url)))
    return env.ASSETS.fetch(req)
  },
  async scheduled(event: ScheduledController, env: Env) {
    const db = cloud(env.DB)
    if (event.cron === '17 * * * *') return review(env)
    if (event.cron === '*/3 * * * *') {
      await cluster(db, env.AUTO_PUBLISH !== 'false')
      return
    }
    await due(db)
  },
}
