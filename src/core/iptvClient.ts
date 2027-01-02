/**
 * Client-side access to the official iptv-org API.
 *
 * No directory data is stored in this repository. Responses live only in the
 * browser's IndexedDB (catalog) or Cache API (text/EPG sources).
 */

export const IPTV_API_BASE = 'https://iptv-org.github.io/api';

export const IPTV_ENDPOINTS = {
  channels: 'channels.json',
  streams: 'streams.json',
  logos: 'logos.json',
  categories: 'categories.json',
  locales: 'locales.json',
  feeds: 'feeds.json',
  guides: 'guides.json',
  blocklist: 'blocklist.json'
} as const;

export type IptvEndpoint = (typeof IPTV_ENDPOINTS)[keyof typeof IPTV_ENDPOINTS];

export interface ApiChannel {
  id: string;
  name: string;
  country: string;
  languages?: string[];
  categories?: string[];
  is_nsfw?: boolean;
  closed?: string | null;
  logo?: string | null;
}

export interface ApiStream {
  channel: string | null;
  feed?: string | null;
  url: string;
  quality?: string | null;
  status?: string | null;
  labels?: string[];
}

export interface ApiLogo {
  channel: string;
  feed?: string | null;
  url: string;
  width?: number;
  height?: number;
  format?: string | null;
}

export interface ApiCategory {
  id: string;
  name: string;
  description?: string;
}

export interface ApiLocale {
  code: string;
  name: string;
  language: string;
  country?: string | null;
  script?: string | null;
  namespaces?: string[];
}

export interface ApiFeed {
  channel: string;
  id: string;
  name?: string;
  is_main?: boolean;
  broadcast_area?: string[];
  timezones?: string[];
  languages?: string[];
}

export interface GuideSource {
  channel: string | null;
  feed?: string | null;
  site?: string;
  site_id?: string;
  site_name?: string;
  lang?: string;
  sources?: Array<{ host?: string; url: string; format?: string }>;
  /** Optional inline programmes are accepted for offline/test snapshots. */
  programmes?: Array<Record<string, unknown>>;
}

export interface CatalogSnapshot {
  channels: ApiChannel[];
  streams: ApiStream[];
  logos: ApiLogo[];
  categories: ApiCategory[];
  locales: ApiLocale[];
  feeds: ApiFeed[];
}

interface CacheEnvelope<T> {
  version: 1;
  fetchedAt: number;
  data: T;
}

import { isGateEnabled } from './remoteGate';

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DB_NAME = 'free-your-tv-client';
const DB_VERSION = 1;
const DB_STORE = 'snapshots';
const CACHE_NAME = 'free-your-tv-api-v1';
const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const pendingRequests = new Map<string, Promise<unknown>>();
const SNAPSHOT_TTL = 24 * 60 * 60 * 1000;
const MAX_MEMORY_SNAPSHOTS = 12;
const MAX_PERSISTED_SNAPSHOTS = 24;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isEnvelope(value: unknown): value is CacheEnvelope<unknown> {
  return (
    isRecord(value) &&
    value.version === 1 &&
    typeof value.fetchedAt === 'number' &&
    Number.isFinite(value.fetchedAt) &&
    value.fetchedAt >= 0 &&
    'data' in value
  );
}

function fresh(envelope: CacheEnvelope<unknown> | null, ttlMs: number): envelope is CacheEnvelope<unknown> {
  return Boolean(envelope && Date.now() - envelope.fetchedAt <= ttlMs);
}

function isExpired(envelope: CacheEnvelope<unknown>, now = Date.now()): boolean {
  return now - envelope.fetchedAt > SNAPSHOT_TTL;
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: unknown }).name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

/** Map insertion order is the LRU order: reads and writes move entries to the end. */
function pruneMemoryCache(): void {
  const cutoff = Date.now() - SNAPSHOT_TTL;
  for (const [key, envelope] of memoryCache) {
    if (envelope.fetchedAt < cutoff) memoryCache.delete(key);
  }
  while (memoryCache.size > MAX_MEMORY_SNAPSHOTS) {
    const oldest = memoryCache.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    memoryCache.delete(oldest);
  }
}

function touchMemorySnapshot(key: string, envelope: CacheEnvelope<unknown>): void {
  memoryCache.delete(key);
  memoryCache.set(key, envelope);
  pruneMemoryCache();
}

function getMemorySnapshot(key: string): CacheEnvelope<unknown> | null {
  const envelope = memoryCache.get(key);
  if (!envelope) return null;
  if (isExpired(envelope)) {
    memoryCache.delete(key);
    return null;
  }
  touchMemorySnapshot(key, envelope);
  return envelope;
}

let databasePromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  databasePromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const finish = (database: IDBDatabase | null): void => {
      if (settled) return;
      settled = true;
      if (timeout !== null) clearTimeout(timeout);
      resolve(database);
    };
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(DB_STORE)) database.createObjectStore(DB_STORE);
      };
      request.onsuccess = () => finish(request.result);
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
      timeout = setTimeout(() => finish(null), 2_000);
    } catch {
      finish(null);
    }
  }).catch(() => null);
  return databasePromise;
}

interface StoredSnapshotEntry {
  key: string;
  value: unknown;
}

async function readIndexedDbEntries(database: IDBDatabase): Promise<StoredSnapshotEntry[]> {
  return new Promise((resolve) => {
    const entries: StoredSnapshotEntry[] = [];
    try {
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(entries);
          return;
        }
        entries.push({ key: String(cursor.key), value: cursor.value as unknown });
        cursor.continue();
      };
      request.onerror = () => resolve(entries);
    } catch {
      resolve(entries);
    }
  });
}

async function deleteIndexedDbKeys(database: IDBDatabase, keys: ReadonlySet<string>): Promise<void> {
  if (keys.size === 0) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      const store = transaction.objectStore(DB_STORE);
      for (const key of keys) store.delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readIndexedDb(key: string): Promise<CacheEnvelope<unknown> | null> {
  const database = await openDatabase();
  if (!database) return null;
  pruneMemoryCache();
  return new Promise((resolve) => {
    try {
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).get(key);
      request.onsuccess = () => {
        const value: unknown = request.result;
        if (!isEnvelope(value) || isExpired(value)) {
          void deleteIndexedDbKeys(database, new Set([key]));
          resolve(null);
          return;
        }
        touchMemorySnapshot(key, value);
        resolve(value);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDb(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  // Do not swallow quota errors: writeSnapshot needs them to purge and retry.
  await new Promise<void>((resolve, reject) => {
    try {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      transaction.objectStore(DB_STORE).put(envelope, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB write failed'));
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB write aborted'));
    } catch (error) {
      reject(error);
    }
  });
}

function cacheRequestKey(key: string): string {
  // text: keys are internal cache namespaces, not valid Request URLs.
  return key.startsWith('text:') ? key.slice(5) : key;
}

async function readCacheApi(key: string): Promise<CacheEnvelope<unknown> | null> {
  if (typeof caches === 'undefined' || typeof Request === 'undefined') return null;
  const requestKey = cacheRequestKey(key);
  try {
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(requestKey);
    if (!response) return null;
    const value: unknown = await response.json();
    if (!isEnvelope(value) || isExpired(value)) {
      await cache.delete(requestKey);
      return null;
    }
    touchMemorySnapshot(key, value);
    return value;
  } catch {
    return null;
  }
}

async function writeCacheApi(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  if (typeof caches === 'undefined' || typeof Request === 'undefined' || typeof Response === 'undefined') return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    new Request(cacheRequestKey(key)),
    new Response(JSON.stringify(envelope), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  );
}

/** Delete expired snapshots, and optionally make room by evicting the oldest fresh ones. */
async function purgeStoredSnapshots(enforceLimit = false): Promise<void> {
  const now = Date.now();
  const database = await openDatabase();
  if (database) {
    const entries = await readIndexedDbEntries(database);
    const keysToDelete = new Set<string>();
    const candidates: Array<{ key: string; fetchedAt: number }> = [];
    for (const entry of entries) {
      if (!isEnvelope(entry.value) || isExpired(entry.value, now)) {
        keysToDelete.add(entry.key);
      } else {
        candidates.push({ key: entry.key, fetchedAt: entry.value.fetchedAt });
      }
    }
    if (enforceLimit && candidates.length > MAX_PERSISTED_SNAPSHOTS) {
      candidates.sort((a, b) => a.fetchedAt - b.fetchedAt);
      const removeCount = candidates.length - MAX_PERSISTED_SNAPSHOTS;
      for (let index = 0; index < removeCount; index += 1) {
        const oldest = candidates[index];
        if (oldest) keysToDelete.add(oldest.key);
      }
    }
    await deleteIndexedDbKeys(database, keysToDelete);
  }

  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(CACHE_NAME);
    const requests = await cache.keys();
    const entries: Array<{ request: Request; value: unknown }> = [];
    for (const request of requests) {
      try {
        const response = await cache.match(request);
        entries.push({ request, value: response ? await response.json() : null });
      } catch {
        entries.push({ request, value: null });
      }
    }
    const requestsToDelete: Request[] = [];
    const candidates: Array<{ request: Request; fetchedAt: number }> = [];
    for (const entry of entries) {
      if (!isEnvelope(entry.value) || isExpired(entry.value, now)) {
        requestsToDelete.push(entry.request);
      } else {
        candidates.push({ request: entry.request, fetchedAt: entry.value.fetchedAt });
      }
    }
    if (enforceLimit && candidates.length > MAX_PERSISTED_SNAPSHOTS) {
      candidates.sort((a, b) => a.fetchedAt - b.fetchedAt);
      const removeCount = candidates.length - MAX_PERSISTED_SNAPSHOTS;
      for (let index = 0; index < removeCount; index += 1) {
        const oldest = candidates[index];
        if (oldest) requestsToDelete.push(oldest.request);
      }
    }
    for (const request of requestsToDelete) await cache.delete(request);
  } catch {
    // Cache API unavailable: memory and IndexedDB remain usable.
  }
}

/** Startup cleanup of expired catalog/EPG snapshots. */
export async function purgeExpiredSnapshots(): Promise<void> {
  pruneMemoryCache();
  await purgeStoredSnapshots();
}

async function readSnapshot(key: string): Promise<CacheEnvelope<unknown> | null> {
  const memory = getMemorySnapshot(key);
  if (memory) return memory;
  const indexed = await readIndexedDb(key);
  if (indexed) return indexed;
  return readCacheApi(key);
}

async function writeSnapshot(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  touchMemorySnapshot(key, envelope);
  const write = async (): Promise<void> => {
    if (key.startsWith('text:')) {
      await writeCacheApi(key, envelope);
    } else {
      await writeIndexedDb(key, envelope);
    }
  };
  try {
    await write();
  } catch (error) {
    if (!isQuotaError(error)) return;
    await purgeStoredSnapshots(true);
    try {
      await write();
    } catch {
      // The bounded in-memory snapshot remains available if persistence is full.
    }
  }
}

async function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = 15_000): Promise<Response> {
  const controller = new AbortController();
  const onAbort = (): void => controller.abort();
  init.signal?.addEventListener('abort', onAbort, { once: true });
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', onAbort);
  }
}

export interface FetchOptions {
  ttlMs?: number;
  force?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function loadWithCache<T>(
  key: string,
  url: string,
  parse: (response: Response) => Promise<T>,
  options: FetchOptions
): Promise<T> {
  if (!isGateEnabled()) {
    throw new Error('Remote gate is disabled.');
  }
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  if (!options.force) {
    const cached = await readSnapshot(key);
    if (fresh(cached, ttlMs)) return cached.data as T;
  }

  const pending = pendingRequests.get(url) as Promise<T> | undefined;
  if (pending) return pending;

  const request = (async (): Promise<T> => {
    try {
      const response = await fetchWithTimeout(
        url,
        { signal: options.signal, cache: 'no-cache', mode: 'cors' },
        options.timeoutMs
      );
      if (!response.ok) throw new Error(`IPTV HTTP ${response.status}`);
      const data = await parse(response);
      await writeSnapshot(key, { version: 1, fetchedAt: Date.now(), data });
      return data;
    } catch (error) {
      // A stale browser snapshot is more useful than an empty catalog when a
      // public endpoint is temporarily unavailable.
      const stale = await readSnapshot(key);
      if (stale) return stale.data as T;
      throw error;
    }
  })();
  pendingRequests.set(url, request);
  try {
    return await request;
  } finally {
    pendingRequests.delete(url);
  }
}

export function fetchIptvJson<T>(
  endpoint: IptvEndpoint,
  options: FetchOptions = {}
): Promise<T> {
  const url = `${IPTV_API_BASE}/${endpoint}`;
  return loadWithCache<T>(`json:${url}`, url, async (response) => {
    const value: unknown = await response.json();
    if (!Array.isArray(value)) throw new Error(`Invalid IPTV response: ${endpoint}`);
    return value as T;
  }, options);
}

export function fetchIptvText(
  url: string,
  options: FetchOptions = {}
): Promise<string> {
  if (!/^https:\/\//i.test(url)) return Promise.reject(new Error('EPG sources must use HTTPS'));
  return loadWithCache<string>(`text:${url}`, url, (response) => response.text(), options);
}

/** Load the complete public catalog without embedding any of it in Git. */
export async function loadCatalogSnapshot(options: FetchOptions = {}): Promise<CatalogSnapshot> {
  const optional = <T>(promise: Promise<T>): Promise<T | []> => promise.catch(() => [] as []);
  const [channels, streams, logos, categories, locales, feeds] = await Promise.all([
    fetchIptvJson<ApiChannel[]>(IPTV_ENDPOINTS.channels, options),
    fetchIptvJson<ApiStream[]>(IPTV_ENDPOINTS.streams, options),
    optional(fetchIptvJson<ApiLogo[]>(IPTV_ENDPOINTS.logos, options)),
    optional(fetchIptvJson<ApiCategory[]>(IPTV_ENDPOINTS.categories, options)),
    optional(fetchIptvJson<ApiLocale[]>(IPTV_ENDPOINTS.locales, options)),
    optional(fetchIptvJson<ApiFeed[]>(IPTV_ENDPOINTS.feeds, options))
  ]);
  return { channels, streams, logos, categories, locales, feeds };
}
