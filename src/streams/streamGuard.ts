import { fetchIptvJson, IPTV_ENDPOINTS } from '../core/iptvClient';
import {
  getSecurityPolicy,
  isChannelBlockedByGate,
  isGateEnabled,
  isUrlBlockedByGate,
  startRemoteGate,
  stopRemoteGate,
  syncRemoteGate
} from '../core/remoteGate';
import { mergeBlocklistEntries, normalizeBlocklistChannel } from './customBlocklist';
import {
  isAllowedStreamDestinationUrl,
  validateStreamDestinationUrl
} from './streamDestination';

export const BLOCKLIST_URL = `https://iptv-org.github.io/api/${IPTV_ENDPOINTS.blocklist}`;
export const BLOCKLIST_CSV_URL =
  'https://raw.githubusercontent.com/iptv-org/database/master/data/blocklist.csv';
export const BLOCKLIST_SYNC_INTERVAL_MS = 2 * 60 * 1000;

const BLOCKLIST_CACHE_KEY = 'fytv_blocklist_cache_v1';
const MAX_BLOCKLIST_ENTRIES = 2_000;
const MAX_BLOCKLIST_TEXT_LENGTH = 400;
const MANIFEST_TIMEOUT_MS = 7_000;

export type StreamRejectionReason = 'blocklist' | 'drm' | 'encrypted' | 'http' | 'destination';
export type BlocklistSyncStatus = 'syncing' | 'ready' | 'error';

export interface BlocklistEntry {
  channel: string;
  reason: string;
  ref: string;
}

export interface StreamChannelIdentity {
  id?: string;
  name?: string;
  feed?: string;
}

export interface StreamRejection {
  reason: StreamRejectionReason;
  channel?: string;
  method?: string;
  status?: number;
}

export interface StreamGuardStatus {
  status: BlocklistSyncStatus;
  lastSyncedAt: number | null;
  entries: number;
  error: boolean;
}

interface BlocklistCache {
  version: 1;
  syncedAt: number;
  entries: BlocklistEntry[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isNonEmptyString(value: unknown, maximum = 2_048): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum;
}

/** Normalize names for exact, punctuation-insensitive directory matching. */
export function normalizeChannelName(value: string): string {
  return normalizeBlocklistChannel(value);
}

/** Parse RFC-style CSV rows, including quoted commas and escaped quotes. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  row.push(field);
  if (row.some((value) => value.trim().length > 0)) rows.push(row);
  return rows;
}

/** Parse the official iptv-org/database data/blocklist.csv format. */
export function parseBlocklistCsv(text: string): BlocklistEntry[] {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (rows.length === 0) throw new Error('The blocklist is empty');

  const header = rows[0].map((value) => value.trim().toLocaleLowerCase());
  const channelIndex = Math.max(0, header.indexOf('channel'));
  const reasonIndex = header.includes('reason') ? header.indexOf('reason') : 1;
  const refIndex = header.includes('ref') ? header.indexOf('ref') : 2;
  const hasHeader = header.includes('channel');
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const entries = new Map<string, BlocklistEntry>();

  for (const row of dataRows) {
    const channel = row[channelIndex]?.trim().slice(0, MAX_BLOCKLIST_TEXT_LENGTH) ?? '';
    if (!isNonEmptyString(channel, MAX_BLOCKLIST_TEXT_LENGTH)) continue;
    const reason = (row[reasonIndex]?.trim().toLocaleLowerCase() || 'unspecified').slice(0, 64);
    const ref = row[refIndex]?.trim().slice(0, MAX_BLOCKLIST_TEXT_LENGTH) ?? '';
    const entry = { channel, reason, ref };
    const key = normalizeChannelName(channel);
    if (key && !entries.has(key)) entries.set(key, entry);
    if (entries.size >= MAX_BLOCKLIST_ENTRIES) break;
  }
  return [...entries.values()];
}

/** Parse blocklist.json, with a CSV fallback for older cached mirrors/tests. */
export function parseBlocklist(value: unknown): BlocklistEntry[] {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    if (text.startsWith('[')) return parseBlocklist(JSON.parse(text));
    return parseBlocklistCsv(text);
  }
  if (!Array.isArray(value)) throw new Error('Invalid blocklist response');
  const entries: BlocklistEntry[] = [];
  for (const candidate of value) {
    if (!isRecord(candidate)) continue;
    const channel = typeof candidate.channel === 'string' ? candidate.channel.trim().slice(0, MAX_BLOCKLIST_TEXT_LENGTH) : '';
    const reason = typeof candidate.reason === 'string' ? candidate.reason.trim().toLowerCase() : 'unspecified';
    const ref = typeof candidate.ref === 'string' ? candidate.ref.trim().slice(0, MAX_BLOCKLIST_TEXT_LENGTH) : '';
    if (!isNonEmptyString(channel, MAX_BLOCKLIST_TEXT_LENGTH)) continue;
    entries.push({
      channel,
      reason: isNonEmptyString(reason, 64) ? reason : 'unspecified',
      ref
    });
  }
  return entries;
}

const DRM_DIRECTIVE_PATTERN = /^#KODIPROP\s*:|\blicense_(?:type|key)\b/i;

/** Detect signed private CDN token-auth query parameters without flagging anonymous session tokens. */
export function hasPrivateTokenAuth(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const blockedParams = new Set(getSecurityPolicy().privateTokenParams);
  if (blockedParams.size === 0) return false;
  try {
    const parsed = new URL(rawUrl);
    for (const key of parsed.searchParams.keys()) {
      if (blockedParams.has(key.toLowerCase())) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Inspect every line of an HLS manifest for encryption/DRM indicators.
 * Rejects `#EXT-X-KEY`, `#EXT-X-SESSION-KEY` (except explicit `METHOD=NONE`
 * without a `skd://` URI), `METHOD=AES-128`, `METHOD=SAMPLE-AES`, `skd://`,
 * M3U license directives (`#KODIPROP`, `license_type`, `license_key`), and
 * `#EXT-X-SESSION-DATA` entries referencing DRM/license systems.
 */
export function inspectHlsManifest(
  manifest: string,
  channel?: StreamChannelIdentity
): StreamRejection | null {
  const policy = getSecurityPolicy();
  if (!policy.blockDrm && !policy.blockLicenseDirectives) return null;
  for (const rawLine of manifest.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (policy.blockLicenseDirectives && DRM_DIRECTIVE_PATTERN.test(line)) {
      return {
        reason: 'drm',
        channel: channel?.name,
        method: 'LICENSE_DIRECTIVE'
      };
    }

    if (policy.blockDrm && /^#EXT-X-SESSION-DATA\s*:/i.test(line)) {
      const lower = line.toLowerCase();
      if (policy.drmKeywords.some((kw) => kw && lower.includes(kw))) {
        return {
          reason: 'drm',
          channel: channel?.name,
          method: 'SESSION_DATA_DRM'
        };
      }
    }

    if (policy.blockDrm && /skd:\/\//i.test(line)) {
      return {
        reason: 'drm',
        channel: channel?.name,
        method: 'FAIRPLAY'
      };
    }

    const explicitMethodMatch = line.match(/METHOD\s*=\s*"?(AES-128|AES-256|SAMPLE-AES(?:-[A-Z0-9]+)?)"?/i);
    const keyTagMatch = line.match(/^#EXT-X-(?:SESSION-)?KEY\s*:\s*(.*)$/i);
    if (keyTagMatch) {
      const attributes = keyTagMatch[1];
      const methodMatch = attributes.match(/(?:^|,)\s*METHOD\s*=\s*(?:"([^"]*)"|([^,]*))/i);
      const method = (methodMatch?.[1] ?? methodMatch?.[2] ?? '').trim().toUpperCase();
      if (method === 'NONE') continue;
      return {
        reason: method === 'AES-128' || method === 'AES-256' ? 'encrypted' : 'drm',
        channel: channel?.name,
        method: method || 'UNKNOWN'
      };
    }

    if (policy.blockDrm && explicitMethodMatch) {
      const method = explicitMethodMatch[1].toUpperCase();
      return {
        reason: method === 'AES-128' || method === 'AES-256' ? 'encrypted' : 'drm',
        channel: channel?.name,
        method
      };
    }
  }
  return null;
}

function isEncryptedMetadata(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.encrypted === true) return true;
  const method = typeof value.method === 'string' ? value.method.toUpperCase() : '';
  const httpMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
  if (method && method !== 'NONE' && !httpMethods.has(method)) return true;
  const keyFormat = typeof value.keyFormat === 'string' ? value.keyFormat : '';
  if (keyFormat && keyFormat !== 'identity') return true;
  return false;
}

function httpStatus(value: unknown): number | null {
  if (!isRecord(value)) return null;
  const response = isRecord(value.response) ? value.response : null;
  const candidates = [value.status, value.code, response?.status, response?.code];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === '') continue;
    const status = typeof candidate === 'number' ? candidate : Number(candidate);
    if (status === 401 || status === 403 || status === 451) return status;
  }
  return null;
}

const METADATA_NESTED_KEYS = [
  'response',
  'error',
  'err',
  'networkDetails',
  'details',
  'frag',
  'initSegment',
  'decryptdata',
  'levelKey'
] as const;

function inspectMetadataValue(
  value: unknown,
  seen: Set<object>,
  depth: number
): StreamRejection | null {
  if (!isRecord(value) || depth > 6 || seen.has(value)) return null;
  seen.add(value);

  const status = httpStatus(value);
  if (status) return { reason: 'http', status };
  if (isEncryptedMetadata(value)) return { reason: 'drm' };
  const details = typeof value.details === 'string' ? value.details.toLowerCase() : '';
  const type = typeof value.type === 'string' ? value.type.toLowerCase() : '';
  if (
    type.includes('keysystem') ||
    details.includes('keysystem') ||
    details.includes('decrypt') ||
    details.includes('key_loading') ||
    details.includes('keyloading') ||
    details.includes('keyloaded')
  ) {
    return { reason: 'drm' };
  }

  if (Array.isArray(value.sessionKeys)) {
    for (const key of value.sessionKeys) {
      const rejection = inspectMetadataValue(key, seen, depth + 1);
      if (rejection) return rejection;
    }
  }
  if (Array.isArray(value.encryptedFragments) && value.encryptedFragments.length > 0) {
    return { reason: 'drm' };
  }

  for (const key of METADATA_NESTED_KEYS) {
    const rejection = inspectMetadataValue(value[key], seen, depth + 1);
    if (rejection) return rejection;
  }
  return null;
}

/** Inspect hls.js key/EME and HTTP metadata without retaining stream URLs. */
export function inspectHlsMetadata(value: unknown): StreamRejection | null {
  return inspectMetadataValue(value, new Set<object>(), 0);
}

function readCache(): BlocklistCache | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(BLOCKLIST_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      typeof parsed.syncedAt !== 'number' ||
      !Number.isFinite(parsed.syncedAt) ||
      parsed.syncedAt < 0
    ) {
      return null;
    }
    if (!Array.isArray(parsed.entries)) return null;
    const entries = parsed.entries.filter(
      (entry): entry is BlocklistEntry =>
        isRecord(entry) &&
        isNonEmptyString(entry.channel, MAX_BLOCKLIST_TEXT_LENGTH) &&
        isNonEmptyString(entry.reason, 64) &&
        typeof entry.ref === 'string' &&
        entry.ref.length <= MAX_BLOCKLIST_TEXT_LENGTH
    );
    return { version: 1, syncedAt: parsed.syncedAt, entries: entries.slice(0, MAX_BLOCKLIST_ENTRIES) };
  } catch {
    return null;
  }
}

function writeCache(cache: BlocklistCache): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BLOCKLIST_CACHE_KEY, JSON.stringify(cache));
    }
  } catch {
    // The in-memory list remains usable when storage is restricted.
  }
}

export class StreamGuard {
  private entries = new Map<string, BlocklistEntry>();
  private listeners = new Set<(status: StreamGuardStatus) => void>();
  private status: StreamGuardStatus = { status: 'syncing', lastSyncedAt: null, entries: 0, error: false };
  private syncPromise: Promise<void> | null = null;
  private timer: number | null = null;
  private onlineHandler: (() => void) | null = null;
  private started = false;
  private readonly fetcher: typeof fetch;
  private readonly useCustomFetcher: boolean;

  constructor(fetcher?: typeof fetch) {
    this.useCustomFetcher = Boolean(fetcher);
    this.fetcher = fetcher ?? ((input, init) => fetch(input, init));
    for (const entry of mergeBlocklistEntries([])) {
      this.entries.set(normalizeChannelName(entry.channel), entry);
    }
    const cached = readCache();
    if (cached) {
      for (const entry of mergeBlocklistEntries(cached.entries)) {
        this.entries.set(normalizeChannelName(entry.channel), entry);
      }
      this.status = {
        status: 'ready',
        lastSyncedAt: cached.syncedAt,
        entries: this.entries.size,
        error: false
      };
    } else {
      this.status = { ...this.status, entries: this.entries.size };
    }
  }

  getStatus(): StreamGuardStatus {
    return { ...this.status };
  }

  subscribe(listener: (status: StreamGuardStatus) => void): () => void {
    this.listeners.add(listener);
    try {
      listener(this.getStatus());
    } catch {
      // Ignore a faulty observer; the guard remains active.
    }
    return () => this.listeners.delete(listener);
  }

  start(): void {
    startRemoteGate();
    if (this.started) return;
    this.started = true;
    void this.synchronize();
    if (typeof window !== 'undefined') {
      this.timer = window.setInterval(() => void this.synchronize(), BLOCKLIST_SYNC_INTERVAL_MS);
      this.onlineHandler = () => void this.synchronize();
      window.addEventListener('online', this.onlineHandler);
    }
  }

  stop(): void {
    stopRemoteGate();
    this.started = false;
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.onlineHandler && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
  }

  async synchronize(): Promise<void> {
    if (this.syncPromise) return this.syncPromise;
    this.setStatus({ status: 'syncing', error: false });
    this.syncPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        let remoteEntries: BlocklistEntry[];
        if (this.useCustomFetcher) {
          const response = await this.fetcher(BLOCKLIST_URL, {
            signal: controller.signal,
            mode: 'cors',
            cache: 'no-cache'
          });
          if (!response.ok) throw new Error(`Blocklist HTTP ${response.status}`);
          const text = await response.text();
          if (text.trimStart().startsWith('#EXTM3U')) {
            // Compatibility with older injected fetchers that only know the CSV URL.
            const fallback = await this.fetcher(BLOCKLIST_CSV_URL, {
              signal: controller.signal,
              mode: 'cors',
              cache: 'no-cache'
            });
            if (!fallback.ok) throw new Error(`Blocklist HTTP ${fallback.status}`);
            remoteEntries = parseBlocklistCsv(await fallback.text());
          } else {
            remoteEntries = parseBlocklist(text);
          }
        } else {
          try {
            remoteEntries = parseBlocklist(
              await fetchIptvJson<unknown[]>(IPTV_ENDPOINTS.blocklist, {
                force: true,
                signal: controller.signal
              })
            );
          } catch {
            const fallback = await this.fetcher(BLOCKLIST_CSV_URL, {
              signal: controller.signal,
              mode: 'cors',
              cache: 'no-cache'
            });
            if (!fallback.ok) throw new Error(`Blocklist HTTP ${fallback.status}`);
            remoteEntries = parseBlocklistCsv(await fallback.text());
          }
        }
        const entries = mergeBlocklistEntries(remoteEntries);
        const syncedAt = Date.now();
        this.entries = new Map(
          entries.map((entry) => [normalizeChannelName(entry.channel), entry] as const)
        );
        writeCache({ version: 1, syncedAt, entries });
        this.status = {
          status: 'ready',
          lastSyncedAt: syncedAt,
          entries: this.entries.size,
          error: false
        };
        this.notify();
      } catch {
        // Keep the last known cache and allow the next scheduled synchronization.
        this.status = { ...this.status, status: 'error', error: true };
        this.notify();
      } finally {
        clearTimeout(timeout);
      }
    })().finally(() => {
      this.syncPromise = null;
    });
    return this.syncPromise;
  }

  async ready(): Promise<void> {
    const hasCachedSnapshot = this.status.lastSyncedAt !== null;
    try {
      this.start();
      // A valid cache is enough for immediate playback; the startup refresh continues
      // in the background and notifies listeners when it completes.
      if (!hasCachedSnapshot && this.syncPromise) await this.syncPromise;
    } catch {
      // Playback can still use the last known cache if a host API is unavailable.
    }
  }

  isChannelBlocked(channel?: StreamChannelIdentity): boolean {
    if (!isGateEnabled()) return true;
    if (!channel) return false;
    if (isChannelBlockedByGate([channel.id, channel.name, channel.feed])) return true;
    const names = [channel.id, channel.name, channel.feed]
      .filter((value): value is string => Boolean(value))
      .map(normalizeChannelName)
      .filter(Boolean);
    return names.some((name) => this.entries.has(name));
  }

  getStreamRejection(url: string, channel?: StreamChannelIdentity): StreamRejection | null {
    if (!isGateEnabled()) {
      return { reason: 'blocklist', channel: channel?.name };
    }
    if (isUrlBlockedByGate(url)) {
      return { reason: 'blocklist', channel: channel?.name };
    }
    // Single destination policy (F2): HTTPS only, no embedded credentials,
    // no non-standard ports, no private/loopback/link-local destinations.
    const destination = validateStreamDestinationUrl(url);
    if (!destination.ok) {
      return {
        reason: 'destination',
        channel: channel?.name,
        method: destination.issue ? `DESTINATION_${destination.issue.toUpperCase()}` : 'DESTINATION'
      };
    }
    const policy = getSecurityPolicy();
    if (policy.requireHttpsStreams && !url.toLowerCase().startsWith('https://')) {
      return { reason: 'http', channel: channel?.name };
    }
    if (policy.blockTokenAuth && hasPrivateTokenAuth(url)) {
      return { reason: 'drm', channel: channel?.name, method: 'TOKEN_AUTH' };
    }
    if (!this.isChannelBlocked(channel)) return null;
    return { reason: 'blocklist', channel: channel?.name };
  }

  async checkStream(
    url: string,
    channel?: StreamChannelIdentity,
    signal?: AbortSignal
  ): Promise<StreamRejection | null> {
    if (!isGateEnabled()) {
      await syncRemoteGate();
      if (!isGateEnabled()) return { reason: 'blocklist', channel: channel?.name };
    }
    const immediate = this.getStreamRejection(url, channel);
    if (immediate) return immediate;
    await this.ready();
    if (signal?.aborted) return null;
    const blocked = this.getStreamRejection(url, channel);
    if (blocked) return blocked;

    // Preflight the initial playlist so encrypted key tags are rejected before playback.
    // A CORS failure is left to the player, which may still support native HLS.
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const timeout = setTimeout(
      () => controller.abort(),
      getSecurityPolicy().manifestTimeoutMs || MANIFEST_TIMEOUT_MS
    );
    try {
      const response = await this.fetcher(url, {
        signal: controller.signal,
        mode: 'cors',
        cache: 'no-store'
      });
      if (getSecurityPolicy().hardBlockStatuses.includes(response.status)) {
        return { reason: 'http', status: response.status, channel: channel?.name };
      }
      // Re-validate the final URL after any redirects the fetch followed.
      if (response.url && !isAllowedStreamDestinationUrl(response.url)) {
        return { reason: 'destination', channel: channel?.name, method: 'DESTINATION_REDIRECT' };
      }
      if (!response.ok) return null;
      const manifest = await response.text();
      if (!manifest.trimStart().startsWith('#EXTM3U')) return null;
      const rejection = inspectHlsManifest(manifest, channel);
      if (!rejection) markRecentlyChecked(url);
      return rejection;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  private setStatus(patch: Partial<StreamGuardStatus>): void {
    this.status = { ...this.status, ...patch };
    this.notify();
  }

  private notify(): void {
    const snapshot = this.getStatus();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // A UI listener must not break synchronization or playback guarding.
      }
    }
  }
}

export const streamGuard = new StreamGuard();

export function startStreamGuard(): void {
  streamGuard.start();
}

export function stopStreamGuard(): void {
  streamGuard.stop();
}

export function synchronizeBlocklist(): Promise<void> {
  return streamGuard.synchronize();
}

export function getStreamGuardStatus(): StreamGuardStatus {
  return streamGuard.getStatus();
}

export function subscribeToStreamGuard(
  listener: (status: StreamGuardStatus) => void
): () => void {
  return streamGuard.subscribe(listener);
}

// Short-lived cache of preflight-verified URLs to avoid redundant network
// probes when switching between the guide preview and full playback.
const recentChecks = new Map<string, number>();
const RECENT_CHECK_TTL_MS = 60_000;

export function wasRecentlyChecked(url: string, maxAgeMs = RECENT_CHECK_TTL_MS): boolean {
  const at = recentChecks.get(url);
  return at !== undefined && Date.now() - at <= maxAgeMs;
}

function markRecentlyChecked(url: string): void {
  if (recentChecks.size > 200) {
    const cutoff = Date.now() - RECENT_CHECK_TTL_MS;
    for (const [key, at] of recentChecks) {
      if (at < cutoff) recentChecks.delete(key);
    }
    if (recentChecks.size > 200) recentChecks.clear();
  }
  recentChecks.set(url, Date.now());
}

export function getStreamRejection(
  url: string,
  channel?: StreamChannelIdentity
): StreamRejection | null {
  return streamGuard.getStreamRejection(url, channel);
}

export async function checkStream(
  url: string,
  channel?: StreamChannelIdentity,
  signal?: AbortSignal
): Promise<StreamRejection | null> {
  return streamGuard.checkStream(url, channel, signal);
}
