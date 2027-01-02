import { WALLPAPERS } from '../config/wallpapers';
import { DEFAULT_REGION_CODE } from '../config/regions';
import type { Locale } from '../i18n';

export const PREFERENCES_STORAGE_KEY = 'fytv_preferences_v1';
export const WALLPAPER_INTERVAL_OPTIONS = [0, 1, 5, 15, 30, 60] as const;
export const TEXT_SCALE_OPTIONS = ['normal', 'large', 'xlarge'] as const;
export const VIDEO_QUALITY_OPTIONS = ['auto', '720p', '1080p'] as const;
export type VideoQuality = (typeof VIDEO_QUALITY_OPTIONS)[number];

export type TextScale = (typeof TEXT_SCALE_OPTIONS)[number];

export interface TvPreferences {
  wallpaperIndex: number;
  /** Zero disables automatic wallpaper changes. */
  wallpaperIntervalMinutes: number;
  textScale: TextScale;
  locale: Locale;
  region: string;
  /** Maximum HLS playback resolution; 'auto' leaves ABR fully in control. */
  videoQuality: VideoQuality;
}

export type TvPreferencesPatch = Partial<TvPreferences>;

function detectBrowserLocale(): Locale {
  try {
    if (typeof navigator === 'undefined') return 'en';
    const lang = (navigator.language || '').toLowerCase();
    if (lang.startsWith('fr')) return 'fr';
    if (lang.startsWith('es')) return 'es';
    if (lang.startsWith('de')) return 'de';
  } catch {
    // Fallback to English when navigator is unavailable.
  }
  return 'en';
}

export const DEFAULT_PREFERENCES: TvPreferences = {
  wallpaperIndex: 0,
  wallpaperIntervalMinutes: 5,
  textScale: 'normal',
  locale: 'en',
  region: DEFAULT_REGION_CODE,
  videoQuality: 'auto'
};

const PREFERENCE_KEYS = new Set([
  'wallpaperIndex',
  'wallpaperIntervalMinutes',
  'textScale',
  'locale',
  'region',
  'videoQuality'
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'fr' || value === 'es' || value === 'de';
}

function isRegion(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{2}$/.test(value);
}

function isWallpaperIndex(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < WALLPAPERS.length
  );
}

function isWallpaperInterval(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    (WALLPAPER_INTERVAL_OPTIONS as readonly number[]).includes(value)
  );
}

function isTextScale(value: unknown): value is TextScale {
  return (TEXT_SCALE_OPTIONS as readonly string[]).includes(value as string);
}

function isVideoQuality(value: unknown): value is VideoQuality {
  return (VIDEO_QUALITY_OPTIONS as readonly string[]).includes(value as string);
}

/** Validate and whitelist a remote or local settings patch. */
export function sanitizePreferencesPatch(value: unknown): TvPreferencesPatch | null {
  if (!isRecord(value)) return null;
  if (Object.keys(value).some((key) => !PREFERENCE_KEYS.has(key))) return null;
  const patch: TvPreferencesPatch = {};
  let recognized = false;

  if (value.wallpaperIndex !== undefined) {
    if (!isWallpaperIndex(value.wallpaperIndex)) return null;
    patch.wallpaperIndex = value.wallpaperIndex;
    recognized = true;
  }
  if (value.wallpaperIntervalMinutes !== undefined) {
    if (!isWallpaperInterval(value.wallpaperIntervalMinutes)) return null;
    patch.wallpaperIntervalMinutes = value.wallpaperIntervalMinutes;
    recognized = true;
  }
  if (value.textScale !== undefined) {
    if (!isTextScale(value.textScale)) return null;
    patch.textScale = value.textScale;
    recognized = true;
  }
  if (value.locale !== undefined) {
    if (!isLocale(value.locale)) return null;
    patch.locale = value.locale;
    recognized = true;
  }
  if (value.region !== undefined) {
    if (!isRegion(value.region)) return null;
    patch.region = value.region;
    recognized = true;
  }
  if (value.videoQuality !== undefined) {
    if (!isVideoQuality(value.videoQuality)) return null;
    patch.videoQuality = value.videoQuality;
    recognized = true;
  }
  return recognized ? patch : null;
}

export function isTvPreferences(value: unknown): value is TvPreferences {
  return normalizeTvPreferences(value) !== null;
}

/** Validate stored/remote preferences, filling defaults for newly added keys. */
export function normalizeTvPreferences(value: unknown): TvPreferences | null {
  if (!isRecord(value)) return null;
  if (Object.keys(value).some((key) => !PREFERENCE_KEYS.has(key))) return null;
  if (
    !isWallpaperIndex(value.wallpaperIndex) ||
    !isWallpaperInterval(value.wallpaperIntervalMinutes) ||
    !isTextScale(value.textScale) ||
    !isLocale(value.locale) ||
    !isRegion(value.region)
  ) {
    return null;
  }
  return {
    wallpaperIndex: value.wallpaperIndex,
    wallpaperIntervalMinutes: value.wallpaperIntervalMinutes,
    textScale: value.textScale,
    locale: value.locale,
    region: value.region,
    videoQuality: isVideoQuality(value.videoQuality) ? value.videoQuality : 'auto'
  };
}

export function mergePreferences(
  current: TvPreferences,
  patch: TvPreferencesPatch
): TvPreferences {
  return { ...current, ...patch };
}

function readStoredPreferences(): TvPreferences {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFERENCES };
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed: unknown = JSON.parse(raw);
    const normalized = normalizeTvPreferences(parsed);
    if (!normalized) return { ...DEFAULT_PREFERENCES };
    return normalized;
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function loadPreferences(): TvPreferences {
  const stored = readStoredPreferences();
  // Migrate the original independent locale/region keys without overwriting a
  // newer synchronized preference value.
  try {
    if (typeof localStorage === 'undefined') return stored;
    const rawPreferences = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (rawPreferences) return stored;
    const locale = localStorage.getItem('fytv_locale');
    const region = localStorage.getItem('fytv_region');
    return {
      ...stored,
      locale: isLocale(locale) ? locale : detectBrowserLocale(),
      region: isRegion(region) ? region : stored.region
    };
  } catch {
    return stored;
  }
}

export function savePreferences(preferences: TvPreferences): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    }
  } catch {
    // Keep the in-memory preferences when storage is unavailable.
  }
}

export function applyPreferencesToDocument(preferences: TvPreferences): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.textScale = preferences.textScale;
  document.documentElement.lang = preferences.locale;
}
