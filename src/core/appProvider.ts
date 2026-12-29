import { isSystemPackage } from '../config/systemBlacklist';
import appsRegistry from '../data/appsRegistry.json';

export interface NativeAppEntry {
  packageName: string;
  label: string;
  banner?: string | null;
  icon?: string | null;
  hasLeanbackLauncher?: boolean;
  hasLauncher?: boolean;
}

interface RegistryEntry {
  id: string;
  name: string;
  androidPackage: string;
  deepLink: string;
  webUrl: string;
  brandColor: string;
  textColor?: string;
  regions: string[] | 'all';
  svgLogo?: string;
}

export interface LauncherApp {
  id: string;
  name: string;
  kind: 'app';
  source: 'native';
  packageName: string;
  deepLink?: string;
  banner: string | null;
  icon: string | null;
  svgLogo: string | null;
  accentColor: string;
  textColor?: string;
}

export type TvPlatform = 'firetv' | 'androidtv' | 'roku' | 'smarttv' | 'web';

/** Detect the current TV platform from the user agent and native bridge. */
export function detectTvPlatform(): TvPlatform {
  if (typeof window === 'undefined') return 'web';
  const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '').toLowerCase();
  if (window.AndroidLauncher) return /aft|silk|fire/i.test(ua) ? 'firetv' : 'androidtv';
  if (/\b(aft[a-z0-9]*|silk|fire\s*tv)\b/i.test(ua)) return 'firetv';
  if (/\b(android\s*tv|googletv|bravia|shield\s*android|android)\b/i.test(ua)) return 'androidtv';
  if (/\broku\b/i.test(ua)) return 'roku';
  if (/\b(tizen|web0s|webos|smart-tv|smarttv)\b/i.test(ua)) return 'smarttv';
  return 'web';
}

/** A web/TV shortcut is never represented as an installed native application. */
export interface WebTvShortcut {
  id: string;
  name: string;
  kind: 'web';
  source: 'web';
  url: string;
  androidPackage?: string;
  deepLink?: string;
  banner?: null;
  icon?: null;
  svgLogo: string | null;
  accentColor: string;
  textColor?: string;
}

export type AppEntry = LauncherApp | WebTvShortcut;

declare global {
  interface Window {
    AndroidLauncher?: {
      getInstalledApps?: () => NativeAppEntry[];
      launchApp?: (packageName: string) => void;
      launchSystemSettings?: (section: string) => void;
    };
  }
}

const HIDDEN_APPS_KEY = 'fytv_hidden_apps';

export function loadHiddenApps(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_APPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenApps(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_APPS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors.
  }
}

const REGISTRY = appsRegistry as RegistryEntry[];

/**
 * Return only applications reported by the native Android client bridge.
 * The registry is metadata enrichment, never a source of fabricated installations.
 */
export function getInstalledNativeApps(): LauncherApp[] {
  if (typeof window === 'undefined') return [];
  const hidden = new Set(loadHiddenApps());
  const nativeBridge = window.AndroidLauncher;
  if (!nativeBridge || typeof nativeBridge.getInstalledApps !== 'function') return [];

  let rawApps: NativeAppEntry[];
  try {
    const detected = nativeBridge.getInstalledApps() ?? [];
    rawApps = Array.isArray(detected) ? detected : [];
  } catch {
    return [];
  }
  return rawApps
    .filter((app) => {
      if (typeof app.packageName !== 'string' || typeof app.label !== 'string') return false;
      if (!app.packageName || !app.label) return false;
      if (!app.hasLeanbackLauncher && !app.hasLauncher) return false;
      if (isSystemPackage(app.packageName)) return false;
      if (hidden.has(app.packageName)) return false;
      return true;
    })
    .map((app) => {
      const reg = REGISTRY.find((entry) => entry.androidPackage === app.packageName);
      return {
        id: app.packageName,
        name: app.label,
        kind: 'app' as const,
        source: 'native' as const,
        packageName: app.packageName,
        deepLink: reg?.deepLink,
        banner: app.banner ?? null,
        icon: app.icon ?? null,
        svgLogo: reg?.svgLogo ?? null,
        accentColor: reg?.brandColor ?? '#14161B',
        textColor: reg?.textColor ?? '#FFFFFF'
      };
    });
}

export function getWebTvShortcuts(regionCode = 'all'): WebTvShortcut[] {
  return REGISTRY.filter((entry) => {
    if (!entry.webUrl.startsWith('https://')) return false;
    return entry.regions === 'all' || entry.regions.includes(regionCode);
  }).map((entry) => ({
    id: entry.id,
    name: entry.name,
    kind: 'web' as const,
    source: 'web' as const,
    url: entry.webUrl,
    androidPackage: entry.androidPackage,
    deepLink: entry.deepLink,
    svgLogo: entry.svgLogo ?? null,
    accentColor: entry.brandColor,
    textColor: entry.textColor
  }));
}

export function launchApp(app: LauncherApp): void {
  if (typeof window === 'undefined') return;
  if (app.source === 'native' && app.packageName && window.AndroidLauncher?.launchApp) {
    window.AndroidLauncher.launchApp(app.packageName);
  }
}

export function launchWebShortcut(shortcut: WebTvShortcut): void {
  if (typeof window === 'undefined' || shortcut.source !== 'web') return;
  let safeUrl: URL;
  try {
    safeUrl = new URL(shortcut.url);
  } catch {
    return;
  }
  if (safeUrl.protocol !== 'https:') return;

  const platform = detectTvPlatform();
  if (platform === 'androidtv' || platform === 'firetv') {
    if (shortcut.androidPackage && window.AndroidLauncher?.launchApp) {
      window.AndroidLauncher.launchApp(shortcut.androidPackage);
      return;
    }
    if (shortcut.androidPackage && /^[a-z0-9_.]+$/i.test(shortcut.androidPackage)) {
      const fallback = encodeURIComponent(safeUrl.href);
      window.location.href = `intent://#Intent;package=${shortcut.androidPackage};S.browser_fallback_url=${fallback};end`;
      return;
    }
  }
  window.open(safeUrl.href, '_blank', 'noopener,noreferrer');
}
