/**
 * Minimal synchronous secret-storage abstraction (F5).
 *
 * Web builds keep Nostr private keys and pairing tokens in `sessionStorage`
 * (per-tab, cleared when the tab session ends) with an in-memory fallback for
 * restricted WebViews, instead of the shared-origin `localStorage` that every
 * other GitHub Pages site under `bwillou1.github.io` can read.
 *
 * Native wrappers can provide an `AndroidSecureStorage` bridge backed by the
 * Android Keystore; when present it takes precedence over `sessionStorage`:
 *   AndroidSecureStorage.getItem(key) / setItem(key, value) / removeItem(key)
 */
export interface SecureStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface NativeSecureStorageBridge {
  getItem?: (key: string) => string | null;
  setItem?: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function nativeBridge(): NativeSecureStorageBridge | null {
  try {
    const candidate = (globalThis as { AndroidSecureStorage?: NativeSecureStorageBridge }).AndroidSecureStorage;
    return candidate && typeof candidate.getItem === 'function' ? candidate : null;
  } catch {
    return null;
  }
}

class MemoryStorage implements SecureStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

class SessionSecureStorage implements SecureStorage {
  private readonly memory = new MemoryStorage();

  private sessionStorageOrNull(): Storage | null {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    } catch {
      return null;
    }
  }

  getItem(key: string): string | null {
    const bridge = nativeBridge();
    if (bridge?.getItem) {
      try {
        return bridge.getItem(key) ?? null;
      } catch {
        return null;
      }
    }
    const storage = this.sessionStorageOrNull();
    if (storage) {
      try {
        return storage.getItem(key);
      } catch {
        return this.memory.getItem(key);
      }
    }
    return this.memory.getItem(key);
  }

  setItem(key: string, value: string): void {
    const bridge = nativeBridge();
    if (bridge?.setItem) {
      try {
        bridge.setItem(key, value);
        return;
      } catch {
        // Fall through to session storage.
      }
    }
    const storage = this.sessionStorageOrNull();
    if (storage) {
      try {
        storage.setItem(key, value);
        return;
      } catch {
        // Fall through to the in-memory copy.
      }
    }
    this.memory.setItem(key, value);
  }

  removeItem(key: string): void {
    const bridge = nativeBridge();
    if (bridge?.removeItem) {
      try {
        bridge.removeItem(key);
      } catch {
        // Continue with web storage cleanup.
      }
    }
    const storage = this.sessionStorageOrNull();
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore restricted storage.
      }
    }
    this.memory.removeItem(key);
  }
}

export const secureStorage: SecureStorage = new SessionSecureStorage();

/** Remove a legacy `localStorage` entry (pre-migration secret) if present. */
export function purgeLegacyLocalStorageKey(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage.
  }
}
