/**
 * Recalcula todos los eventos existentes en la base D1 local con el pipeline actual
 * (título limpio, media_count dentro del universo esperado, perfiles, scores, etc.)
 * y limpia prefijos de formato en los titulares de artículos ya guardados.
 *
 * Uso: npx tsx scripts/recompute-local.ts
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type SqlDb, normalizeParams } from '../src/worker/db';
import { recomputeEvent } from '../src/worker/ingest';
import { cleanTitle } from '../src/worker/nlp';

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    let stats;
    try {
      stats = statSync(full);
    } catch {
      continue;
    }
    if (stats.isDirectory()) walk(full, out);
    else if (/\.sqlite$/i.test(entry)) out.push(full);
  }
  return out;
}

function findD1File(): string {
  const roots = [resolve('.wrangler/state/v3/d1'), resolve('.wrangler/state')];
  const candidates: string[] = [];
  for (const root of roots) {
    for (const file of walk(root)) {
      if (candidates.includes(file)) continue;
      try {
        const probe = new DatabaseSync(file, { readOnly: true });
        const row = probe.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'events'`).get();
        probe.close();
        if (row) candidates.push(file);
      } catch {
        // No es una base D1 válida.
      }
    }
    if (candidates.length > 0) break;
  }
  if (candidates.length === 0) throw new Error('No se encontró la base D1 local.');
  candidates.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return candidates[0];
}

function createNodeDb(path: string): { db: SqlDb; close: () => void } {
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const db: SqlDb = {
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...normalizeParams(params)) as unknown as T[];
    },
    async first<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const row = sqlite.prepare(sql).get(...normalizeParams(params));
      return (row ?? null) as unknown as T | null;
    },
    async run(sql: string, params: unknown[] = []) {
      const info = sqlite.prepare(sql).run(...normalizeParams(params));
      return { changes: Number(info.changes ?? 0) };
    },
  };
  return { db, close: () => sqlite.close() };
}

async function main() {
  const file = findD1File();
  console.log(`Base local: ${file}`);
  const { db, close } = createNodeDb(file);
  try {
    // 1. Limpiar títulos de artículos guardados con prefijos de formato ("VIDEO | ...").
    const articles = await db.all<{ id: string; title: string }>(`SELECT id, title FROM articles`);
    let cleaned = 0;
    for (const article of articles) {
      const next = cleanTitle(article.title);
      if (next && next !== article.title) {
        await db.run(`UPDATE articles SET title = ? WHERE id = ?`, [next, article.id]);
        cleaned += 1;
      }
    }
    console.log(`Artículos con título limpiado: ${cleaned}/${articles.length}`);

    // 2. Recalcular cada evento.
    const events = await db.all<{ id: string }>(`SELECT id FROM events ORDER BY created_at ASC`);
    const now = new Date();
    let ok = 0;
    for (const [index, event] of events.entries()) {
      const done = await recomputeEvent({ db, now }, event.id);
      if (done) ok += 1;
      if ((index + 1) % 100 === 0) console.log(`  ${index + 1}/${events.length} eventos recalculados…`);
    }
    console.log(`Eventos recalculados: ${ok}/${events.length}`);
  } finally {
    close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
