import { useCallback, useEffect, useState } from 'react';
import type { ApiError } from '../shared/types';

export class ApiRequestError extends Error {
  status: number;
  detail?: string;

  constructor(message: string, status: number, detail?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.detail = detail;
  }
}

interface CacheEntry {
  at: number;
  data: unknown;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 20_000;

function readCache<T>(path: string): T | null {
  const hit = cache.get(path);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(path);
    return null;
  }
  return hit.data as T;
}

export async function apiGet<T>(
  path: string,
  options: { signal?: AbortSignal; fresh?: boolean } = {},
): Promise<T> {
  if (!options.fresh) {
    const hit = readCache<T>(path);
    if (hit !== null) return hit;
  }
  let response: Response;
  try {
    response = await fetch(path, { signal: options.signal, headers: { accept: 'application/json' } });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiRequestError('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', 0);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const err = (body ?? {}) as Partial<ApiError>;
    throw new ApiRequestError(err.error || `Error ${response.status}`, response.status, err.detail);
  }
  cache.set(path, { at: Date.now(), data: body });
  return body as T;
}

export interface UseApiResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useApi<T>(path: string | null, options: { fresh?: boolean } = {}): UseApiResult<T> {
  const fresh = options.fresh ?? false;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>(() => ({
    data: path ? readCache<T>(path) : null,
    loading: Boolean(path) && !(path && readCache<T>(path)),
    error: null,
  }));

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    const cached = nonce === 0 && !fresh ? readCache<T>(path) : null;
    setState({ data: cached, loading: cached === null, error: null });
    apiGet<T>(path, { signal: controller.signal, fresh: fresh || nonce > 0 })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState((prev) => ({
          data: prev.data,
          loading: false,
          error: error instanceof Error ? error.message : 'Error inesperado',
        }));
      });
    return () => controller.abort();
  }, [path, fresh, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, loading: state.loading, error: state.error, reload };
}

/** Reloj reactivo para etiquetas "hace X min". */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} — Radar Chile` : 'Radar Chile';
  }, [title]);
}
