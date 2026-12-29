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

const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;
const DB_NAME = 'free-your-tv-client';
const DB_VERSION = 1;
const DB_STORE = 'snapshots';
const CACHE_NAME = 'free-your-tv-api-v1';
const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const pendingRequests = new Map<string, Promise<unknown>>();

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

let databasePromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  databasePromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (database: IDBDatabase | null): void => {
      if (settled) return;
      settled = true;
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
      setTimeout(() => finish(null), 2_000);
    } catch {
      finish(null);
    }
  }).catch(() => null);
  return databasePromise;
}

async function readIndexedDb(key: string): Promise<CacheEnvelope<unknown> | null> {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const transaction = database.transaction(DB_STORE, 'readonly');
      const request = transaction.objectStore(DB_STORE).get(key);
      request.onsuccess = () => resolve(isEnvelope(request.result) ? request.result : null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDb(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = database.transaction(DB_STORE, 'readwrite');
      transaction.objectStore(DB_STORE).put(envelope, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => resolve();
      transaction.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readCacheApi(key: string): Promise<CacheEnvelope<unknown> | null> {
  if (typeof caches === 'undefined' || typeof Request === 'undefined') return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match(key);
    if (!response) return null;
    const value: unknown = await response.json();
    return isEnvelope(value) ? value : null;
  } catch {
    return null;
  }
}

async function writeCacheApi(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  if (typeof caches === 'undefined' || typeof Request === 'undefined' || typeof Response === 'undefined') return;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      new Request(key),
      new Response(JSON.stringify(envelope), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );
  } catch {
    // IndexedDB or memory still provides a local fallback.
  }
}

async function readSnapshot(key: string): Promise<CacheEnvelope<unknown> | null> {
  const memory = memoryCache.get(key);
  if (memory) return memory;
  const indexed = await readIndexedDb(key);
  if (indexed) {
    memoryCache.set(key, indexed);
    return indexed;
  }
  const cacheApi = await readCacheApi(key);
  if (cacheApi) memoryCache.set(key, cacheApi);
  return cacheApi;
}

async function writeSnapshot(key: string, envelope: CacheEnvelope<unknown>): Promise<void> {
  memoryCache.set(key, envelope);
  if (key.startsWith('text:')) {
    await writeCacheApi(key, envelope);
  } else {
    await writeIndexedDb(key, envelope);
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
