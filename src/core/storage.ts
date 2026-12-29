import { DEFAULT_REGION_CODE } from '../config/regions';
import type { Locale } from '../i18n';

const KEYS = {
  region: 'fytv_region',
  locale: 'fytv_locale',
  favorites: 'fytv_favorites'
} as const;

export function loadSavedRegion(): string {
  try {
    return localStorage.getItem(KEYS.region) || DEFAULT_REGION_CODE;
  } catch {
    return DEFAULT_REGION_CODE;
  }
}

export function saveRegion(code: string): void {
  try {
    localStorage.setItem(KEYS.region, code);
  } catch {
    // Ignore storage errors in private mode or restricted TV browsers.
  }
}

export function loadSavedLocale(): Locale | null {
  try {
    const raw = localStorage.getItem(KEYS.locale);
    if (raw === 'en' || raw === 'fr' || raw === 'es' || raw === 'de') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem(KEYS.locale, locale);
  } catch {
    // Ignore storage errors.
  }
}

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.favorites);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.favorites, JSON.stringify(ids));
  } catch {
    // Ignore storage errors.
  }
}

const KNOWN_INDEXED_DBS = ['free-your-tv-client'];
const KNOWN_CACHE_NAMES = ['free-your-tv-api-v1'];

/**
 * Remove all locally stored preferences, custom streams, cached API snapshots,
 * and IndexedDB databases for this origin.
 */
export async function clearAllLocalData(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') localStorage.clear();
  } catch {
    // Ignore storage errors.
  }
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
  } catch {
    // Ignore storage errors.
  }

  const dbNames = new Set<string>(KNOWN_INDEXED_DBS);
  if (typeof indexedDB !== 'undefined') {
    try {
      if (typeof indexedDB.databases === 'function') {
        const databases = await indexedDB.databases();
        for (const db of databases) {
          if (db.name) dbNames.add(db.name);
        }
      }
    } catch {
      // Fallback to known database names when databases() is unsupported.
    }
    await Promise.all(
      Array.from(dbNames).map(
        (name) =>
          new Promise<void>((resolve) => {
            try {
              const request = indexedDB.deleteDatabase(name);
              request.onsuccess = () => resolve();
              request.onerror = () => resolve();
              request.onblocked = () => resolve();
            } catch {
              resolve();
            }
          })
      )
    );
  }

  if (typeof caches !== 'undefined') {
    const cacheNames = new Set<string>(KNOWN_CACHE_NAMES);
    try {
      const existing = await caches.keys();
      for (const name of existing) cacheNames.add(name);
    } catch {
      // Fallback to known cache names.
    }
    await Promise.all(
      Array.from(cacheNames).map(async (name) => {
        try {
          await caches.delete(name);
        } catch {
          // Ignore individual cache deletion failures.
        }
      })
    );
  }
}
