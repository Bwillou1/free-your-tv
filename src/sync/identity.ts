import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';

export interface NostrIdentity {
  secretKey: Uint8Array;
  publicKey: string;
}

export const TV_IDENTITY_STORAGE_KEY = 'tv_nostr_identity';

const HEX_32_BYTES = /^[a-f0-9]{64}$/i;
let memoryTvIdentity: NostrIdentity | null = null;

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

function readStoredTvIdentity(): NostrIdentity | null {
  try {
    const raw = localStorage.getItem(TV_IDENTITY_STORAGE_KEY);
    if (!raw) return null;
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

/**
 * Returns the TV's permanent Nostr identity. The private key is deliberately
 * stored under tv_nostr_identity so changing phones never changes the TV identity.
 */
export function loadOrCreateTvIdentity(): NostrIdentity {
  if (memoryTvIdentity) return memoryTvIdentity;
  const stored = readStoredTvIdentity();
  if (stored) {
    memoryTvIdentity = stored;
    return stored;
  }

  const identity = createNostrIdentity();
  memoryTvIdentity = identity;
  try {
    localStorage.setItem(
      TV_IDENTITY_STORAGE_KEY,
      JSON.stringify({ secretKey: bytesToHex(identity.secretKey), publicKey: identity.publicKey })
    );
  } catch {
    // The in-memory identity still keeps this TV session stable if storage is blocked.
  }
  return identity;
}
