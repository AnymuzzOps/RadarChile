import { desk, edit, publicData } from './newsroom.ts'
import { health } from './monitor.ts'
import type { DB } from './store.ts'
import { prepare } from './core.ts'

async function authorized(req: Request, secret?: string) {
  if (!secret || secret.length < 24) return false
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ') || auth.length > 512) return false
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [a, b] = await Promise.all([digest(auth.slice(7)), digest(secret)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
const json = (v: unknown, status = 200, cache = 'no-store') =>
  Response.json(v, { status, headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } })
export async function api(req: Request, db: DB, token?: string) {
  const url = new URL(req.url)
  if (req.method === 'GET') {
    if (url.pathname === '/api/edition') return json(await publicData(db), 200, 'public, max-age=45')
    if (url.pathname === '/api/health') return json(await health(db), 200, 'public, max-age=60')
    if (url.pathname === '/api/history') {
      const seq = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER)
      if (!Number.isSafeInteger(seq)) return json({ error: 'Cursor inválido' }, 400)
      const rows = await db.all<{ seq: number; payload: string; at: string }>(
        `SELECT seq,payload,at FROM audit WHERE action='published' AND seq<? AND EXISTS(SELECT 1 FROM cases WHERE id=audit.entry AND status='published') ORDER BY seq DESC LIMIT 30`,
        seq,
      )
      return json(
        rows.map((r) => ({ seq: r.seq, at: r.at, event: prepare(JSON.parse(r.payload)) })),
        200,
        'public, max-age=60',
      )
    }
  }
  if (url.pathname !== '/api/admin') return json({ error: 'No disponible' }, 404)
  if (!(await authorized(req, token)))
    return json({ error: 'Acceso denegado. Comprueba la clave de administración.' }, 401)
  if (req.method === 'POST') {
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return json({ error: 'Se requiere JSON' }, 415)
    const text = await req.text()
    if (text.length > 120000) return json({ error: 'Datos demasiado extensos' }, 413)
    try {
      await edit(db, JSON.parse(text))
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'Revisa los datos' }, 400)
    }
  } else if (req.method !== 'GET') return json({ error: 'Método no permitido' }, 405)
  return json(await desk(db))
}
