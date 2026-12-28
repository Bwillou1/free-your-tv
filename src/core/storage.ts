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
