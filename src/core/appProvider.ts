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
  source: 'native' | 'web';
  packageName?: string;
  deepLink?: string;
  launchUrl?: string;
  banner: string | null;
  icon: string | null;
  svgLogo: string | null;
  accentColor: string;
  textColor?: string;
}

declare global {
  interface Window {
    AndroidLauncher?: {
      getInstalledApps?: () => NativeAppEntry[];
      launchApp?: (packageName: string) => void;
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

export function getInstalledOrWebApps(regionCode: string): LauncherApp[] {
  const hidden = new Set(loadHiddenApps());

  // Tier 1: Native Android TV / Google TV / Fire TV bridge.
  const nativeBridge = window.AndroidLauncher;
  if (nativeBridge && typeof nativeBridge.getInstalledApps === 'function') {
    const rawApps = nativeBridge.getInstalledApps() ?? [];
    return rawApps
      .filter((app) => {
        if (!app.packageName || !app.label) return false;
        if (!app.hasLeanbackLauncher && !app.hasLauncher) return false;
        if (isSystemPackage(app.packageName)) return false;
        if (hidden.has(app.packageName)) return false;
        return true;
      })
      .map((app) => {
        const reg = REGISTRY.find((r) => r.androidPackage === app.packageName);
        return {
          id: app.packageName,
          name: app.label,
          kind: 'app' as const,
          source: 'native' as const,
          packageName: app.packageName,
          deepLink: reg?.deepLink,
          launchUrl: reg?.webUrl,
          banner: app.banner ?? null,
          icon: app.icon ?? null,
          svgLogo: reg?.svgLogo ?? null,
          accentColor: reg?.brandColor ?? '#14161B',
          textColor: reg?.textColor ?? '#FFFFFF'
        };
      });
  }

  // Tier 2: Web / PWA fallback from extensible JSON registry.
  return REGISTRY.filter(
    (entry) =>
      (entry.regions === 'all' || entry.regions.includes(regionCode)) &&
      !hidden.has(entry.id)
  ).map((entry) => ({
    id: entry.id,
    name: entry.name,
    kind: 'app' as const,
    source: 'web' as const,
    packageName: entry.androidPackage,
    deepLink: entry.deepLink,
    launchUrl: entry.webUrl,
    banner: null,
    icon: null,
    svgLogo: entry.svgLogo ?? null,
    accentColor: entry.brandColor,
    textColor: entry.textColor ?? '#FFFFFF'
  }));
}

export function launchApp(app: LauncherApp): void {
  if (app.source === 'native' && app.packageName && window.AndroidLauncher?.launchApp) {
    window.AndroidLauncher.launchApp(app.packageName);
    return;
  }
  if (app.launchUrl) {
    window.open(app.launchUrl, '_blank', 'noopener,noreferrer');
  }
}
