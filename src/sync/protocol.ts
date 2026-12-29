import { DEFAULT_NOSTR_RELAYS } from '../config/relays';
import { getRemoteRelays } from '../core/remoteGate';

function activeRelays(): readonly string[] {
  const remote = getRemoteRelays();
  return remote.length > 0 ? remote : DEFAULT_NOSTR_RELAYS;
}
import type { LiveChannel } from '../core/iptvApi';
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
  | { type: 'favorites'; channels: LiveChannel[]; updatedAt: number }
  | { type: 'profile'; pseudonym: string; updatedAt: number }
  | { type: 'settings'; settings: TvPreferencesPatch; updatedAt: number }
  | { type: 'play'; channel: LiveChannel }
  | { type: 'state_request' }
  | {
      type: 'state';
      channels: LiveChannel[];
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
    channel.streamUrl.startsWith('https://') &&
    (channel.languages === undefined || isStringArrayAtMost(channel.languages, 32, 64)) &&
    (channel.categories === undefined || isStringArrayAtMost(channel.categories, 32, 64)) &&
    (channel.logo === null || isStringAtMost(channel.logo, 2048)) &&
    (channel.quality === null || isStringAtMost(channel.quality, 64))
  );
}

function isChannels(value: unknown): value is LiveChannel[] {
  return Array.isArray(value) && value.length <= 100 && value.every(isLiveChannel);
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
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

const TV_PAIR_TOKEN_STORAGE_KEY = 'fytv_tv_pair_token_v1';
const PHONE_PAIRING_STORAGE_KEY = 'fytv_phone_pairing_v1';

export function createPairToken(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** Load or create a persistent TV pairing token so already-paired phones reconnect automatically. */
export function loadOrCreatePairToken(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(TV_PAIR_TOKEN_STORAGE_KEY);
      if (existing && isPairToken(existing)) return existing;
      const created = createPairToken();
      localStorage.setItem(TV_PAIR_TOKEN_STORAGE_KEY, created);
      return created;
    }
  } catch {
    // Fall back to an in-memory session token if storage is unavailable.
  }
  return createPairToken();
}

/** Rotate and persist a fresh TV pairing token, revoking previously paired phones. */
export function resetPairToken(): string {
  const created = createPairToken();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TV_PAIR_TOKEN_STORAGE_KEY, created);
    }
  } catch {
    // Ignore storage errors.
  }
  return created;
}

/** Persist a scanned pairing payload on the phone for one-time setup. */
export function savePhonePairing(payload: PairingPayload): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        PHONE_PAIRING_STORAGE_KEY,
        JSON.stringify({ tvPublicKey: payload.tvPublicKey, pairToken: payload.pairToken })
      );
    }
  } catch {
    // Ignore storage errors.
  }
}

/** Restore a previously paired TV session on the phone. */
export function loadPhonePairing(): PairingPayload | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PHONE_PAIRING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tvPublicKey?: unknown; pairToken?: unknown };
    if (
      typeof parsed.tvPublicKey === 'string' &&
      typeof parsed.pairToken === 'string' &&
      isPublicKey(parsed.tvPublicKey) &&
      isPairToken(parsed.pairToken)
    ) {
      return { tvPublicKey: parsed.tvPublicKey, pairToken: parsed.pairToken, relays: [...activeRelays()] };
    }
  } catch {
    // Ignore corrupt cache entries.
  }
  return null;
}

/** Clear the remembered TV session on the phone. */
export function clearPhonePairing(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(PHONE_PAIRING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

/** Format a short 8-character human-readable session code (XXXX-XXXX). */
export function formatShortPairCode(pairToken: string): string {
  const clean = pairToken.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean || 'TV';
}

export function createPairingPayload(
  tvPublicKey: string,
  relays: readonly string[] = activeRelays()
): PairingPayload {
  if (!isPublicKey(tvPublicKey)) throw new Error('Invalid TV public key');
  return { tvPublicKey, pairToken: loadOrCreatePairToken(), relays: [...relays] };
}

/** QR/link format: /remote/?tv=<tvPubkey>&token=<pairToken>. */
export function buildPairingUrl(payload: PairingPayload, remoteUrl: string): string {
  const url = new URL(remoteUrl);
  url.search = '';
  url.searchParams.set('tv', payload.tvPublicKey);
  url.searchParams.set('token', payload.pairToken);
  return url.toString();
}

export function parsePairingPayload(params: URLSearchParams): PairingPayload | null {
  const tvPublicKey = params.get('tv');
  const pairToken = params.get('token');
  if (!tvPublicKey || !pairToken || !isPublicKey(tvPublicKey) || !isPairToken(pairToken)) return null;
  return { tvPublicKey, pairToken, relays: [...activeRelays()] };
}
