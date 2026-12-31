import type { D1Database } from '@cloudflare/workers-types';

export interface RunResult {
  changes: number;
}

/** Interfaz mínima común para D1 (Worker) y SQLite local (scripts). */
export interface SqlDb {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  first<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<RunResult>;
}

export type SqlParam = string | number | null;

export function normalizeParams(params: unknown[] = []): SqlParam[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number') return Number.isFinite(p) ? p : 0;
    if (typeof p === 'string') return p;
    return JSON.stringify(p);
  });
}

export function createD1Db(db: D1Database): SqlDb {
  return {
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      const bound = params.length ? stmt.bind(...normalizeParams(params)) : stmt;
      const result = await bound.all<T>();
      return (result.results ?? []) as T[];
    },
    async first<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = db.prepare(sql);
      const bound = params.length ? stmt.bind(...normalizeParams(params)) : stmt;
      const row = await bound.first<T>();
      return (row ?? null) as T | null;
    },
    async run(sql: string, params: unknown[] = []): Promise<RunResult> {
      const stmt = db.prepare(sql);
      const bound = params.length ? stmt.bind(...normalizeParams(params)) : stmt;
      const result = await bound.run();
      return { changes: Number(result.meta?.changes ?? 0) };
    },
  };
}

export function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function parseJsonObject<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
