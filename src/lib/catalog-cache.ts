import { logAppError } from './security-log';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface CacheStore {
  entries: Map<string, CacheEntry<unknown>>;
  pending: Map<string, Promise<unknown>>;
  refreshing: Set<string>;
  retryAt: Map<string, number>;
}

const MAX_CACHE_ENTRIES = 100;
const REFRESH_FAILURE_BACKOFF_MS = 5_000;

const globalForCache = globalThis as unknown as {
  __klipxCatalogCache?: CacheStore;
};

function getStore(): CacheStore {
  if (!globalForCache.__klipxCatalogCache) {
    globalForCache.__klipxCatalogCache = {
      entries: new Map(),
      pending: new Map(),
      refreshing: new Set(),
      retryAt: new Map(),
    };
  }
  return globalForCache.__klipxCatalogCache;
}

function storeValue<T>(store: CacheStore, key: string, value: T, ttlMs: number): void {
  if (!store.entries.has(key) && store.entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = store.entries.keys().next().value;
    if (oldestKey !== undefined) store.entries.delete(oldestKey);
  }
  store.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  store.retryAt.delete(key);
}

function scheduleRefresh<T>(
  store: CacheStore,
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): void {
  if (store.refreshing.has(key)) return;
  const now = Date.now();
  if ((store.retryAt.get(key) ?? 0) > now) return;

  store.refreshing.add(key);
  void loader()
    .then((value) => {
      storeValue(store, key, value, ttlMs);
    })
    .catch((error) => {
      // Jangan mencoba query database lagi pada setiap request ketika DB
      // sedang down/lambat; beri jeda singkat lalu coba lagi.
      store.retryAt.set(key, Date.now() + REFRESH_FAILURE_BACKOFF_MS);
      logAppError('catalog-cache.refresh-failed', error);
    })
    .finally(() => {
      store.refreshing.delete(key);
    });
}

/**
 * In-memory cache with request deduplication and stale-while-revalidate.
 *
 * The first request awaits the loader. While fresh, later requests return
 * immediately. Once expired, the stale value is served immediately while a
 * single background refresh updates the cache for subsequent requests. If a
 * background refresh fails, retries are backed off to avoid a DB stampede.
 */
export async function cachedQuery<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const store = getStore();
  const entry = store.entries.get(key) as CacheEntry<T> | undefined;

  if (entry) {
    if (entry.expiresAt <= Date.now()) {
      if (process.env.VERCEL) {
        try {
          const fresh = await loader();
          storeValue(store, key, fresh, ttlMs);
          return fresh;
        } catch (error) {
          store.retryAt.set(key, Date.now() + REFRESH_FAILURE_BACKOFF_MS);
          logAppError('catalog-cache.refresh-failed', error);
          return entry.value;
        }
      }
      scheduleRefresh(store, key, ttlMs, loader);
    }
    return entry.value;
  }

  const pending = store.pending.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const request = loader()
    .then((value) => {
      storeValue(store, key, value, ttlMs);
      return value;
    })
    .catch((error) => {
      store.retryAt.set(key, Date.now() + REFRESH_FAILURE_BACKOFF_MS);
      throw error;
    })
    .finally(() => {
      store.pending.delete(key);
    });

  store.pending.set(key, request);
  return request;
}
