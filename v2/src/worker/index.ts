import { Hono } from 'hono';
import { getEdition } from './edition';
import { getCommentary, refreshCommentary } from './commentary';
import { readScheduledEdition } from './scheduled-edition';
import { cors } from 'hono/cors';
import type { D1Database, ExecutionContext, ScheduledController } from '@cloudflare/workers-types';
import { ANALYSIS_WINDOW_DAYS, SOURCES } from '../shared/sources';
import { createD1Db } from './db';
import { runIngest } from './ingest';
import {
  getEventDetail,
  getHealth,
  getObservatory,
  getOverview,
  getSources,
  getStats,
  getTimeline,
  listEvents,
} from './queries';
import type { AiBinding } from './ai';

export interface Env {
  DB: D1Database;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  ADMIN_TOKEN?: string;
  AI_SUMMARY?: string;
  AI_COMMENTARY?: string;
  AI_MODEL?: string;
  INGEST_SHARD_SIZE?: string;
  MAX_HYDRATIONS?: string;
  PUBLIC_ORIGIN?: string;
  INGEST_ENABLED?: string;
  AI?: AiBinding;
}

type AppEnv = { Bindings: Env };

const app = new Hono<AppEnv>();

app.use('/api/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization'] }));

app.use('/api/*', async (c, next) => {
  const cacheable=c.req.method==='GET' && !c.req.path.startsWith('/api/admin') && c.req.path!=='/api/health' && c.req.path!=='/api/image';
  let cache:Cache|null=null;const key=new Request(c.req.url);
  if(cacheable){try{cache=caches.default;const hit=await cache.match(key);if(hit){c.res=hit;return;}}catch{cache=null;}}
  await next();
  if (c.req.method === 'GET' && c.res.ok && !c.res.headers.has('cache-control')) {
    c.header('Cache-Control', 'public, max-age=120, stale-while-revalidate=60');
  }
  if(cache && c.res.ok){try{await cache.put(key,c.res.clone());}catch{/* sin caché */}}
});

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function dbNotReady(error: unknown): boolean {
  return /no such table|no such column|D1_ERROR/i.test(errorMessage(error));
}

function handleError(c: { json: (body: unknown, status: 400 | 500 | 503) => Response }, error: unknown): Response {
  const message = errorMessage(error);
  if (dbNotReady(error)) {
    return c.json(
      {
        error: 'Base de datos no inicializada',
        detail: 'Aplica las migraciones (npm run db:migrate) y ejecuta la primera ingesta (npm run ingest:local).',
      },
      503,
    );
  }
  console.error(message); return c.json({ error: 'Error interno' }, 500);
}

function aiConfig(env: Env): { binding: AiBinding; model: string; maxPerRun: number } | null {
  if (env.AI_SUMMARY !== 'true' || !env.AI) return null;
  return { binding: env.AI, model: env.AI_MODEL || '@cf/meta/llama-3.1-8b-instruct', maxPerRun: 4 };
}

function shardSizeOf(env: Env): number {
  const parsed = Number.parseInt(env.INGEST_SHARD_SIZE ?? '4', 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(8, parsed) : 4;
}

// ───────────────────────────── API pública ─────────────────────────────

app.get('/api/health', async (c) => {
  const db = createD1Db(c.env.DB);
  const health = await getHealth(db, c.env.AI_SUMMARY === 'true' && Boolean(c.env.AI));
  c.header('Cache-Control', 'no-store');
  return c.json({...health,monitorEnabled:c.env.INGEST_ENABLED==='true',roundMinutes:Math.ceil(SOURCES.length/shardSizeOf(c.env))*5}, health.ok ? 200 : 503);
});

app.get('/api/edition', async (c) => {
 const now=new Date();
 // Avoid an outbound request in local/CI Wrangler; production only.
 const host=new URL(c.req.url).hostname;
 const scheduled=host==='localhost'||host==='127.0.0.1'?null:await readScheduledEdition(now);
 // The scheduled runner is authoritative when local Worker ingestion is paused.
 // Avoid an expensive duplicate D1 scan for the complete ranking.
 if(scheduled&&c.env.INGEST_ENABLED!=='true')return c.json(scheduled);
 try {
   const local=await getEdition(createD1Db(c.env.DB),now,c.env.INGEST_ENABLED==='true',Math.ceil(SOURCES.length/shardSizeOf(c.env))*5);
   const remoteAt=Date.parse(scheduled?.lastIngestAt??'');
   const localAt=Date.parse(local.lastIngestAt??'');
   return c.json(scheduled&&(!Number.isFinite(localAt)||remoteAt>=localAt)?scheduled:local);
 } catch (error) {return scheduled?c.json(scheduled):handleError(c,error);}
});
app.get('/api/commentary', async (c) => c.json(await getCommentary(createD1Db(c.env.DB))));
app.get('/api/overview', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const overview = await getOverview(db, new Date());
    return c.json(overview);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/events', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const q = c.req.query();
    const result = await listEvents(
      db,
      {
        category: q.category || null,
        region: q.region || null,
        q: q.q || null,
        sort: q.sort || null,
        undercovered: q.undercovered === '1' || q.undercovered === 'true',
        windowDays: q.window ? Number.parseInt(q.window, 10) : undefined,
        limit: q.limit ? Number.parseInt(q.limit, 10) : undefined,
        offset: q.offset ? Number.parseInt(q.offset, 10) : undefined,
      },
      new Date(),
    );
    return c.json(result);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/events/:id', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const detail = await getEventDetail(db, c.req.param('id'), new Date());
    if (!detail) return c.json({ error: 'Acontecimiento no encontrado' }, 404);
    return c.json(detail);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/events/:id/timeline', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const timeline = await getTimeline(db, c.req.param('id'), new Date());
    if (!timeline.event) return c.json({ error: 'Acontecimiento no encontrado' }, 404);
    return c.json(timeline);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/timeline', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const timeline = await getTimeline(db, c.req.query('event') || null, new Date());
    return c.json(timeline);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/observatory', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const limit = c.req.query('limit') ? Number.parseInt(c.req.query('limit') ?? '12', 10) : 12;
    const observatory = await getObservatory(db, new Date(), limit);
    return c.json(observatory);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/sources', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const sources = await getSources(db, new Date());
    return c.json(sources);
  } catch (error) {
    return handleError(c, error);
  }
});

app.get('/api/stats', async (c) => {
  try {
    const db = createD1Db(c.env.DB);
    const stats = await getStats(db, new Date());
    return c.json(stats);
  } catch (error) {
    return handleError(c, error);
  }
});

// Las imágenes externas se abren en la publicación original; no se redistribuyen por proxy.
app.get('/api/image', (c) => c.json({ error:'Imagen disponible en la publicación original' }, 404));

// ───────────────────────────── Administración ─────────────────────────────

app.post('/api/admin/ingest', async (c) => {
  const token = c.env.ADMIN_TOKEN;
  const auth = c.req.header('authorization') ?? '';
  if (!token) return c.json({ error: 'Ingesta manual deshabilitada: falta ADMIN_TOKEN' }, 503);
  if (auth !== `Bearer ${token}`) return c.json({ error: 'No autorizado' }, 401);
  try {
    const db = createD1Db(c.env.DB);
    const body = (await c.req.json().catch(() => ({}))) as { shardIndex?: number; full?: boolean };
    if (body.full === true) {
      return c.json(
        { error: 'La ingesta completa excede el límite de subrequests del Worker', detail: 'Usa shardIndex 0..N-1 o ejecuta npm run ingest:local.' },
        400,
      );
    }
    const shardSize = shardSizeOf(c.env);
    const shardCount = Math.ceil(SOURCES.length / shardSize);
    const shardIndex =
      typeof body.shardIndex === 'number' && Number.isFinite(body.shardIndex)
        ? ((Math.trunc(body.shardIndex) % shardCount) + shardCount) % shardCount
        : Math.floor(Date.now() / (5*60000)) % shardCount;
    const outcome = await runIngest({
      db,
      trigger: 'manual',
      shardIndex,
      shardSize,
      maxAgeDays: ANALYSIS_WINDOW_DAYS,
      hydrationBudget: 8,
      ai: aiConfig(c.env),
    });
    return c.json(outcome.run);
  } catch (error) {
    return handleError(c, error);
  }
});

app.all('/api/*', (c) => c.json({ error: 'Ruta no encontrada' }, 404));

// ───────────────────────────── Cron ─────────────────────────────

async function scheduledRun(env: Env, controller: ScheduledController): Promise<void> {
  if(env.AI_COMMENTARY==='true' && env.AI) {
    try { await refreshCommentary(createD1Db(env.DB),env.AI,new Date(controller.scheduledTime)); } catch (error) { console.warn('Comentario IA no disponible',errorMessage(error)); }
  }
  if(env.INGEST_ENABLED!=='true') return;
  const db = createD1Db(env.DB);
  const shardSize = shardSizeOf(env);
  const shardCount = Math.ceil(SOURCES.length / shardSize);
  const shardIndex = Math.floor(Date.now() / (5*60000)) % shardCount;
  await runIngest({
    db,
    trigger: 'cron',
    shardIndex,
    shardSize,
    maxAgeDays: ANALYSIS_WINDOW_DAYS,
    hydrationBudget: 8,
    ai: aiConfig(env),
  });
  void controller;
}

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(scheduledRun(env, controller));
  },
};
