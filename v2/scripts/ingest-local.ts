/**
 * Ingesta real en local contra la base D1 local de Wrangler.
 *
 * Uso:
 *   npm run db:migrate
 *   npm run ingest:local
 *
 * El script abre el archivo SQLite que Wrangler usa para D1 local (node:sqlite)
 * y ejecuta exactamente el mismo pipeline que el Worker (src/worker/ingest.ts).
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ANALYSIS_WINDOW_DAYS, SOURCES } from '../src/shared/sources';
import { type SqlDb, normalizeParams } from '../src/worker/db';
import { runIngest } from '../src/worker/ingest';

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
  if (candidates.length === 0) {
    throw new Error(
      'No se encontró la base D1 local. Ejecuta primero: npm run db:migrate (y verifica que wrangler.jsonc apunte a migrations/).',
    );
  }
  candidates.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return candidates[0];
}

function createNodeDb(path: string): { db: SqlDb; close: () => void } {
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const db: SqlDb = {
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = sqlite.prepare(sql);
      return stmt.all(...normalizeParams(params)) as unknown as T[];
    },
    async first<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...normalizeParams(params));
      return (row ?? null) as unknown as T | null;
    },
    async run(sql: string, params: unknown[] = []) {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...normalizeParams(params));
      return { changes: Number(info.changes ?? 0) };
    },
  };
  return { db, close: () => sqlite.close() };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const quiet = args.includes('--quiet');
  const maxAgeArg = args.find((a) => a.startsWith('--max-age='));
  const maxAgeDays = maxAgeArg ? Number.parseFloat(maxAgeArg.split('=')[1]) : ANALYSIS_WINDOW_DAYS;

  const path = findD1File();
  console.log(`Base D1 local: ${path}`);
  const { db, close } = createNodeDb(path);
  try {
    const started = Date.now();
    console.log(`Ingesta completa de ${SOURCES.length} fuentes (ventana ${maxAgeDays} días)...\n`);
    const outcome = await runIngest({
      db,
      trigger: 'local',
      full: true,
      maxAgeDays,
      hydrationBudget: 2500,
      sitemapHydrationLimit: 40,
      rssHydrationLimit: 8,
      fetchConcurrency: 6,
      onProgress: quiet ? undefined : (message) => console.log(message),
    });
    const run = outcome.run;
    console.log('\n──────── Resumen de ingesta ────────');
    console.log(`Ejecución:        ${run.id}`);
    console.log(`Fuentes OK/fallas: ${run.sourcesOk}/${run.sourcesFailed}`);
    console.log(`Ítems recibidos:  ${run.itemsFetched}`);
    console.log(`Clasificados OK:  ${run.itemsIncluded}`);
    console.log(`Excluidos:        ${run.itemsExcluded}`);
    console.log(`Nuevos:           ${run.itemsNew} (duplicados ${run.itemsDuplicate})`);
    console.log(`Eventos:          ${run.eventsCreated} creados, ${run.eventsUpdated} actualizados`);
    console.log(`Duración:         ${(run.durationMs / 1000).toFixed(1)} s (total ${((Date.now() - started) / 1000).toFixed(1)} s)`);
    if (outcome.failedSources.length > 0) {
      console.log('\nFuentes con problemas:');
      for (const failure of outcome.failedSources) {
        console.log(`  - ${failure.id}: ${failure.error ?? 'error'} (HTTP ${failure.status})`);
      }
    }

    const top = await db.all<{ title: string; score: number; coverage_rate: number; article_count: number; media_count: number; expected_media: number; category: string; region: string; undercovered: number }>(
      `SELECT title, score, coverage_rate, article_count, media_count, expected_media, category, region, undercovered
         FROM events ORDER BY score DESC LIMIT 12`,
    );
    console.log('\nTop eventos por relevancia:');
    for (const row of top) {
      console.log(
        `  ${row.score.toFixed(1).padStart(5)} | ${row.category.padEnd(11)} | ${String(row.media_count).padStart(2)}/${row.expected_media} medios (${(row.coverage_rate * 100).toFixed(0).padStart(3)}%) | ${String(row.article_count).padStart(3)} notas | ${row.title.slice(0, 88)}`,
      );
    }
    const totals = await db.first<{ events: number; articles: number }>(
      `SELECT (SELECT COUNT(*) FROM events) AS events, (SELECT COUNT(*) FROM articles) AS articles`,
    );
    console.log(`\nTotales en base: ${totals?.events ?? 0} eventos, ${totals?.articles ?? 0} artículos.`);
  } finally {
    close();
  }
}

main().catch((error) => {
  console.error('\nLa ingesta falló:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
