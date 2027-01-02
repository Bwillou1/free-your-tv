import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { purgeLegacyLocalStorageKey, secureStorage } from './secureStorage';

export interface NostrIdentity {
  secretKey: Uint8Array;
  publicKey: string;
}

/**
 * Storage keys for the ephemeral session identities. Values live in the
 * secure (session/native) storage layer, not in shared-origin localStorage
 * (F5). Legacy localStorage copies are migrated once and then purged.
 */
export const TV_IDENTITY_STORAGE_KEY = 'tv_nostr_identity';
export const PHONE_IDENTITY_STORAGE_KEY = 'fytv_phone_nostr_identity_v1';

const HEX_32_BYTES = /^[a-f0-9]{64}$/i;
const memoryIdentities = new Map<string, NostrIdentity>();

export function createNostrIdentity(): NostrIdentity {
  const secretKey = generateSecretKey();
  return { secretKey, publicKey: getPublicKey(secretKey) };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value: string): Uint8Array | null {
  if (!HEX_32_BYTES.test(value)) return null;
  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function parseStoredIdentity(raw: string | null): NostrIdentity | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { secretKey?: unknown; publicKey?: unknown };
    if (typeof parsed.secretKey !== 'string' || typeof parsed.publicKey !== 'string') return null;
    const secretKey = hexToBytes(parsed.secretKey);
    if (!secretKey || !HEX_32_BYTES.test(parsed.publicKey)) return null;
    if (getPublicKey(secretKey).toLowerCase() !== parsed.publicKey.toLowerCase()) return null;
    return { secretKey, publicKey: getPublicKey(secretKey) };
  } catch {
    return null;
  }
}

function readLegacyLocalStorageIdentity(): NostrIdentity | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return parseStoredIdentity(localStorage.getItem(TV_IDENTITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

function storeIdentity(storageKey: string, identity: NostrIdentity): void {
  secureStorage.setItem(
    storageKey,
    JSON.stringify({ secretKey: bytesToHex(identity.secretKey), publicKey: identity.publicKey })
  );
}

/**
 * Load or create the ephemeral identity stored under `storageKey` in secure
 * session storage. For the TV key, a legacy cleartext localStorage identity
 * is migrated into session storage and the localStorage copy is purged.
 */
export function loadOrCreateSessionIdentity(storageKey: string): NostrIdentity {
  const cached = memoryIdentities.get(storageKey);
  if (cached) return cached;

  const stored = parseStoredIdentity(secureStorage.getItem(storageKey));
  if (stored) {
    memoryIdentities.set(storageKey, stored);
    return stored;
  }

  if (storageKey === TV_IDENTITY_STORAGE_KEY) {
    const legacy = readLegacyLocalStorageIdentity();
    purgeLegacyLocalStorageKey(TV_IDENTITY_STORAGE_KEY);
    if (legacy) {
      memoryIdentities.set(storageKey, legacy);
      storeIdentity(storageKey, legacy);
      return legacy;
    }
  }

  const identity = createNostrIdentity();
  memoryIdentities.set(storageKey, identity);
  storeIdentity(storageKey, identity);
  return identity;
}

/**
 * Returns the TV's ephemeral Nostr identity for this session. The private key
 * is no longer persisted long-term in shared-origin localStorage (F5).
 */
export function loadOrCreateTvIdentity(): NostrIdentity {
  return loadOrCreateSessionIdentity(TV_IDENTITY_STORAGE_KEY);
}

/**
 * Returns the phone's identity for this browser session, so an authorized
 * phone reconnects with the same public key after a page reload instead of
 * looking like a brand-new device on every load.
 */
export function loadOrCreatePhoneIdentity(): NostrIdentity {
  return loadOrCreateSessionIdentity(PHONE_IDENTITY_STORAGE_KEY);
}
