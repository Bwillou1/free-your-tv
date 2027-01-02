import { DEFAULT_NOSTR_RELAYS } from '../config/relays';
import { getRemoteRelays, getTimingPolicy } from '../core/remoteGate';
import { isAllowedStreamDestinationUrl } from '../streams/streamDestination';
import { purgeLegacyLocalStorageKey, secureStorage } from './secureStorage';

function activeRelays(): readonly string[] {
  const remote = getRemoteRelays();
  return remote.length > 0 ? remote : DEFAULT_NOSTR_RELAYS;
}
import type { LiveChannel } from '../core/iptvApi';

export type SyncChannel = LiveChannel | ChannelMeta;
import {
  isTvPreferences,
  sanitizePreferencesPatch,
  type TvPreferences,
  type TvPreferencesPatch
} from '../core/preferences';
import { bytesToBase64Url } from './encoding';

export const NOSTR_MESSAGE_KIND = 20000;
export const NOSTR_STATE_KIND = 30078;
export const TV_STATE_D_TAG = 'free-your-tv-state';

export interface PairingPayload {
  tvPublicKey: string;
  pairToken: string;
  relays: readonly string[];
  /** Epoch milliseconds when this pairing token was issued (when known). */
  issuedAt?: number;
  /** Epoch milliseconds after which the pairing token must be rejected. */
  expiresAt?: number;
}

export const REMOTE_COMMANDS = [
  'left',
  'right',
  'up',
  'down',
  'select',
  'back',
  'home',
  'volume_up',
  'volume_down',
  'mute',
  'search'
] as const;

export type RemoteCommand = (typeof REMOTE_COMMANDS)[number];

export type SyncMessage =
  | { type: 'command'; command: RemoteCommand; value?: string }
  | { type: 'favorites'; channels: SyncChannel[]; updatedAt: number }
  | { type: 'profile'; pseudonym: string; updatedAt: number }
  | { type: 'settings'; settings: TvPreferencesPatch; updatedAt: number }
  | { type: 'play'; channel: LiveChannel }
  | { type: 'state_request' }
  | {
      type: 'state';
      channels: SyncChannel[];
      pseudonym: string;
      updatedAt: number;
      settings?: TvPreferences;
    }
  | { type: 'notice'; text: string };

/** The plaintext envelope is encrypted with NIP-44 before it enters event.content. */
export interface NostrEnvelope {
  token: string;
  message: SyncMessage;
}

const PUBLIC_KEY_PATTERN = /^[a-f0-9]{64}$/i;
const PAIR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22,128}$/;

function isStringAtMost(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length <= maximum;
}

function isStringArrayAtMost(value: unknown, maximumItems: number, maximumLength: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maximumItems &&
    value.every((item) => isStringAtMost(item, maximumLength))
  );
}

export function isLiveChannel(value: unknown): value is LiveChannel {
  if (!value || typeof value !== 'object') return false;
  const channel = value as Record<string, unknown>;
  return (
    isStringAtMost(channel.id, 128) &&
    channel.id.length > 0 &&
    isStringAtMost(channel.name, 200) &&
    isStringAtMost(channel.country, 16) &&
    isStringAtMost(channel.category, 64) &&
    isStringAtMost(channel.streamUrl, 2048) &&
    isAllowedStreamDestinationUrl(channel.streamUrl) &&
    (channel.languages === undefined || isStringArrayAtMost(channel.languages, 32, 64)) &&
    (channel.categories === undefined || isStringArrayAtMost(channel.categories, 32, 64)) &&
    (channel.logo === null ||
      channel.logo === '' ||
      (isStringAtMost(channel.logo, 2048) && isAllowedStreamDestinationUrl(channel.logo))) &&
    (channel.quality === null || isStringAtMost(channel.quality, 64))
  );
}

export interface ChannelMeta {
  id: string;
  name: string;
  category?: string;
}

function isChannelMeta(value: unknown): value is ChannelMeta {
  if (!value || typeof value !== 'object') return false;
  const channel = value as Record<string, unknown>;
  return (
    typeof channel.id === 'string' &&
    channel.id.length > 0 &&
    channel.id.length <= 128 &&
    typeof channel.name === 'string' &&
    channel.name.length > 0 &&
    channel.name.length <= 200 &&
    (channel.category === undefined ||
      (typeof channel.category === 'string' && channel.category.length <= 64))
  );
}

function isChannels(value: unknown): value is SyncChannel[] {
  if (!Array.isArray(value) || value.length > 100) return false;
  return value.every((channel) => isLiveChannel(channel) || isChannelMeta(channel));
}

export const MAX_SYNC_REVISION_FUTURE_MS = 5 * 60_000;

export function isPlausibleSyncRevision(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= Date.now() + MAX_SYNC_REVISION_FUTURE_MS
  );
}

function isRevision(value: unknown): value is number {
  return isPlausibleSyncRevision(value);
}

export function isSyncMessage(value: unknown): value is SyncMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  if (message.type === 'command') {
    return (
      typeof message.command === 'string' &&
      (REMOTE_COMMANDS as readonly string[]).includes(message.command) &&
      (message.value === undefined || isStringAtMost(message.value, 500))
    );
  }
  if (message.type === 'favorites') {
    return isChannels(message.channels) && isRevision(message.updatedAt);
  }
  if (message.type === 'profile') {
    return isStringAtMost(message.pseudonym, 40) && isRevision(message.updatedAt);
  }
  if (message.type === 'settings') {
    return isRevision(message.updatedAt) && sanitizePreferencesPatch(message.settings) !== null;
  }
  if (message.type === 'play') return isLiveChannel(message.channel);
  if (message.type === 'state_request') return true;
  if (message.type === 'state') {
    return (
      isChannels(message.channels) &&
      isStringAtMost(message.pseudonym, 40) &&
      isRevision(message.updatedAt) &&
      (message.settings === undefined || isTvPreferences(message.settings))
    );
  }
  return message.type === 'notice' && isStringAtMost(message.text, 200);
}

export function isNostrEnvelope(value: unknown): value is NostrEnvelope {
  if (!value || typeof value !== 'object') return false;
  const envelope = value as Record<string, unknown>;
  return (
    typeof envelope.token === 'string' &&
    PAIR_TOKEN_PATTERN.test(envelope.token) &&
    isSyncMessage(envelope.message)
  );
}

export function isPublicKey(value: string): boolean {
  return PUBLIC_KEY_PATTERN.test(value);
}

export function isPairToken(value: string): boolean {
  return PAIR_TOKEN_PATTERN.test(value);
}

/**
 * Legacy cleartext localStorage keys. Tokens stored there carried no
 * issuance metadata, so they are purged and never honoured again (F1/F5).
 */
const LEGACY_TV_PAIR_TOKEN_STORAGE_KEY = 'fytv_tv_pair_token_v1';
const TV_PAIR_TOKEN_SESSION_KEY = 'fytv_tv_pair_token_session_v1';
const LEGACY_PHONE_PAIRING_STORAGE_KEY = 'fytv_phone_pairing_v1';
const PHONE_PAIRING_SESSION_KEY = 'fytv_phone_pairing_session_v1';

export interface StoredPairToken {
  token: string;
  issuedAt: number;
  expiresAt: number;
}

let memoryPairToken: StoredPairToken | null = null;
let legacyPurged = false;

function purgeLegacyPairTokenStorage(): void {
  if (legacyPurged) return;
  legacyPurged = true;
  purgeLegacyLocalStorageKey(LEGACY_TV_PAIR_TOKEN_STORAGE_KEY);
}

const PAIR_TOKEN_MAX_TTL_MS = 5 * 60_000;

function pairTokenTtlMs(): number {
  const minutes = getTimingPolicy().pairingTokenTtlMinutes;
  const clampedMinutes = Math.min(5, Math.max(1, Math.floor(minutes) || 5));
  return clampedMinutes * 60_000;
}

export function createPairToken(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

function sanitizeStoredPairToken(value: unknown): StoredPairToken | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.token !== 'string' || !isPairToken(record.token)) return null;
  if (typeof record.issuedAt !== 'number' || typeof record.expiresAt !== 'number') return null;
  if (!Number.isFinite(record.issuedAt) || !Number.isFinite(record.expiresAt)) return null;
  if (record.expiresAt <= record.issuedAt) return null;
  if (record.expiresAt - record.issuedAt > PAIR_TOKEN_MAX_TTL_MS) return null;
  return { token: record.token, issuedAt: record.issuedAt, expiresAt: record.expiresAt };
}

/** Issue a fresh ephemeral pairing token with the configured TTL (F1). */
export function issuePairToken(now = Date.now()): StoredPairToken {
  purgeLegacyPairTokenStorage();
  const stored: StoredPairToken = {
    token: createPairToken(),
    issuedAt: now,
    expiresAt: now + pairTokenTtlMs()
  };
  memoryPairToken = stored;
  secureStorage.setItem(TV_PAIR_TOKEN_SESSION_KEY, JSON.stringify(stored));
  return stored;
}

/** Return the current unexpired pairing token, purging it once expired. */
export function getActivePairToken(now = Date.now()): StoredPairToken | null {
  purgeLegacyPairTokenStorage();
  if (memoryPairToken) {
    if (memoryPairToken.expiresAt > now) return memoryPairToken;
    memoryPairToken = null;
    secureStorage.removeItem(TV_PAIR_TOKEN_SESSION_KEY);
    return null;
  }
  try {
    const raw = secureStorage.getItem(TV_PAIR_TOKEN_SESSION_KEY);
    if (!raw) return null;
    const stored = sanitizeStoredPairToken(JSON.parse(raw) as unknown);
    if (!stored || stored.expiresAt <= now) {
      secureStorage.removeItem(TV_PAIR_TOKEN_SESSION_KEY);
      return null;
    }
    memoryPairToken = stored;
    return stored;
  } catch {
    return null;
  }
}

/** Revoke the current pairing token immediately (memory + session storage). */
export function revokePairToken(): void {
  purgeLegacyPairTokenStorage();
  memoryPairToken = null;
  secureStorage.removeItem(TV_PAIR_TOKEN_SESSION_KEY);
}

/** Load the active token or issue a new one. Kept for compatibility. */
export function loadOrCreatePairToken(): string {
  return getActivePairToken()?.token ?? issuePairToken().token;
}

/** Rotate to a fresh token, revoking the previous pairing capability. */
export function resetPairToken(): string {
  return issuePairToken().token;
}

/** Constant-time-ish comparison for decrypted pairing tokens. */
export function pairTokenEquals(candidate: string, expected: string): boolean {
  if (candidate.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < candidate.length; index += 1) {
    difference |= candidate.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

/** Persist a scanned pairing payload on the phone for this browser session. */
export function savePhonePairing(payload: PairingPayload): void {
  purgeLegacyLocalStorageKey(LEGACY_PHONE_PAIRING_STORAGE_KEY);
  secureStorage.setItem(
    PHONE_PAIRING_SESSION_KEY,
    JSON.stringify({
      tvPublicKey: payload.tvPublicKey,
      pairToken: payload.pairToken,
      ...(typeof payload.expiresAt === 'number' ? { expiresAt: payload.expiresAt } : {}),
      savedAt: Date.now()
    })
  );
}

function parseStoredPhonePairing(raw: string | null): PairingPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      tvPublicKey?: unknown;
      pairToken?: unknown;
      expiresAt?: unknown;
    };
    if (
      typeof parsed.tvPublicKey !== 'string' ||
      typeof parsed.pairToken !== 'string' ||
      !isPublicKey(parsed.tvPublicKey) ||
      !isPairToken(parsed.pairToken)
    ) {
      return null;
    }
    return {
      tvPublicKey: parsed.tvPublicKey,
      pairToken: parsed.pairToken,
      relays: [...activeRelays()],
      ...(typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) && parsed.expiresAt > 0
        ? { expiresAt: parsed.expiresAt }
        : {})
    };
  } catch {
    return null;
  }
}

/** Restore a previously paired TV session on the phone (session storage). */
export function loadPhonePairing(): PairingPayload | null {
  const stored = parseStoredPhonePairing(secureStorage.getItem(PHONE_PAIRING_SESSION_KEY));
  if (stored) return stored;
  // One-time migration of a legacy localStorage pairing, then purge it.
  let legacy: PairingPayload | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      legacy = parseStoredPhonePairing(localStorage.getItem(LEGACY_PHONE_PAIRING_STORAGE_KEY));
    }
  } catch {
    legacy = null;
  }
  purgeLegacyLocalStorageKey(LEGACY_PHONE_PAIRING_STORAGE_KEY);
  if (legacy) savePhonePairing(legacy);
  return legacy;
}

/** Clear the remembered TV session on the phone. */
export function clearPhonePairing(): void {
  secureStorage.removeItem(PHONE_PAIRING_SESSION_KEY);
  purgeLegacyLocalStorageKey(LEGACY_PHONE_PAIRING_STORAGE_KEY);
}

const PAIR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function formatDerivedPairCode(bytes: Uint8Array): string {
  let code = '';
  for (let index = 0; index < 8; index += 1) {
    code += PAIR_CODE_ALPHABET[(bytes[index % bytes.length] ?? 0) & 31];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function fallbackDerivedPairBytes(seedText: string): Uint8Array {
  // Display-only fallback when WebCrypto is unavailable: a decorrelated
  // mixing of token + TV key (never a prefix of the token itself).
  let state = 0x811c9dc5;
  for (let index = 0; index < seedText.length; index += 1) {
    state ^= seedText.charCodeAt(index);
    state = Math.imul(state, 0x01000193) >>> 0;
  }
  const bytes = new Uint8Array(5);
  let cursor = state || 1;
  for (let index = 0; index < bytes.length; index += 1) {
    cursor ^= cursor << 13;
    cursor ^= cursor >>> 17;
    cursor ^= cursor << 5;
    cursor >>>= 0;
    bytes[index] = cursor & 0xff;
  }
  return bytes;
}

/**
 * Format the human-readable 8-character verification code (XXXX-XXXX).
 * Derived via HMAC-SHA256 over the pairing token so the displayed code is
 * not a reusable prefix of the secret and cannot authenticate a phone (F1).
 */
export async function formatShortPairCode(pairToken: string, tvPublicKey = ''): Promise<string> {
  if (!pairToken) return 'TV';
  const context = `free-your-tv-pair-code:${tvPublicKey.toLowerCase()}`;
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const encoder = new TextEncoder();
      const key = await subtle.importKey(
        'raw',
        encoder.encode(pairToken),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const signature = await subtle.sign('HMAC', key, encoder.encode(context));
      return formatDerivedPairCode(new Uint8Array(signature));
    }
  } catch {
    // Fall through to the decorrelated display derivation below.
  }
  return formatDerivedPairCode(fallbackDerivedPairBytes(`${pairToken}:${context}`));
}

/** Build the payload describing the currently active token (empty when none). */
export function buildCurrentPairingPayload(
  tvPublicKey: string,
  relays: readonly string[] = activeRelays()
): PairingPayload {
  if (!isPublicKey(tvPublicKey)) throw new Error('Invalid TV public key');
  const active = getActivePairToken();
  return {
    tvPublicKey,
    pairToken: active?.token ?? '',
    relays: [...relays],
    ...(active ? { issuedAt: active.issuedAt, expiresAt: active.expiresAt } : {})
  };
}

export function createPairingPayload(
  tvPublicKey: string,
  relays: readonly string[] = activeRelays()
): PairingPayload {
  if (!isPublicKey(tvPublicKey)) throw new Error('Invalid TV public key');
  const active = getActivePairToken() ?? issuePairToken();
  return {
    tvPublicKey,
    pairToken: active.token,
    relays: [...relays],
    issuedAt: active.issuedAt,
    expiresAt: active.expiresAt
  };
}

/**
 * QR/link format: /remote/#tv=<tvPubkey>&token=<pairToken>&exp=<epochMs>.
 * The secret rides in the URL fragment so it is never sent to a server,
 * logged in referrers, or kept in the address bar after the phone cleans
 * it up with history.replaceState() (F1).
 */
export function buildPairingUrl(payload: PairingPayload, remoteUrl: string): string {
  const url = new URL(remoteUrl);
  url.search = '';
  url.hash = '';
  const params = new URLSearchParams();
  params.set('tv', payload.tvPublicKey);
  params.set('token', payload.pairToken);
  if (typeof payload.expiresAt === 'number' && Number.isFinite(payload.expiresAt)) {
    params.set('exp', String(Math.floor(payload.expiresAt)));
  }
  url.hash = params.toString();
  return url.toString();
}

export function parsePairingPayload(params: URLSearchParams): PairingPayload | null {
  const tvPublicKey = params.get('tv');
  const pairToken = params.get('token');
  if (!tvPublicKey || !pairToken || !isPublicKey(tvPublicKey) || !isPairToken(pairToken)) return null;
  const expRaw = params.get('exp');
  const expiresAt = expRaw ? Number.parseInt(expRaw, 10) : Number.NaN;
  return {
    tvPublicKey,
    pairToken,
    relays: [...activeRelays()],
    ...(Number.isFinite(expiresAt) && expiresAt > 0 ? { expiresAt } : {})
  };
}
