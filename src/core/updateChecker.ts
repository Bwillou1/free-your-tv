import type { Locale } from '../i18n';

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.1';
export const REMOTE_UPDATE_CONFIG_URL = 'https://bwillou1.github.io/free-your-tv/config.json';
export const DEFAULT_RELEASE_URL = 'https://github.com/Bwillou1/free-your-tv/releases/latest';

const DISMISSED_VERSION_KEY = 'freeyourtv.update.dismissedVersion';

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  minVersion: string;
  forced: boolean;
  releaseUrl: string;
  apkUrl: string | null;
  reason: string;
}

interface RawUpdateBlock {
  enabled?: unknown;
  latestVersion?: unknown;
  minVersion?: unknown;
  force?: unknown;
  releaseUrl?: unknown;
  apkUrl?: unknown;
  reason?: unknown;
}

interface RawConfig {
  version?: unknown;
  minAppVersion?: unknown;
  update?: RawUpdateBlock;
}

function parseVersionParts(raw: string): number[] {
  const cleaned = raw.trim().replace(/^v/i, '');
  const numeric = cleaned.split('-')[0] ?? cleaned;
  return numeric.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersionParts(a);
  const pb = parseVersionParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const av = pa[i] ?? 0;
    const bv = pb[i] ?? 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveLocalizedReason(raw: unknown, locale: Locale): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const map = raw as Record<string, unknown>;
    const preferred = map[locale] ?? map.en ?? map.fr ?? map.es ?? map.de;
    if (typeof preferred === 'string') return preferred.trim();
  }
  return '';
}

export function getDismissedUpdateVersion(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_VERSION_KEY);
  } catch {
    return null;
  }
}

export function dismissUpdateVersion(version: string): void {
  try {
    window.localStorage.setItem(DISMISSED_VERSION_KEY, version.trim());
  } catch {
    // Ignore storage restrictions.
  }
}

/**
 * Fetches the remote config.json without caching and determines whether
 * an optional or forced update notice should be displayed.
 */
export async function checkForAppUpdate(locale: Locale): Promise<UpdateInfo | null> {
  try {
    const response = await fetch(REMOTE_UPDATE_CONFIG_URL, {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return null;
    const config = (await response.json()) as RawConfig;
    const block = config?.update;
    if (block && block.enabled === false) return null;

    const latestVersion =
      typeof block?.latestVersion === 'string' && block.latestVersion.trim()
        ? block.latestVersion.trim()
        : typeof config?.version === 'string' && config.version.trim()
          ? config.version.trim()
          : APP_VERSION;

    const minVersion =
      typeof block?.minVersion === 'string' && block.minVersion.trim()
        ? block.minVersion.trim()
        : typeof config?.minAppVersion === 'string' && config.minAppVersion.trim()
          ? config.minAppVersion.trim()
          : '0.0.0';

    const hasNewer = compareVersions(latestVersion, APP_VERSION) > 0;
    const belowMin = compareVersions(APP_VERSION, minVersion) < 0;
    const forced = belowMin || (hasNewer && block?.force === true);

    if (!hasNewer && !belowMin) return null;
    if (!forced && getDismissedUpdateVersion() === latestVersion) return null;

    const releaseUrl = isSafeHttpsUrl(block?.releaseUrl) ? block.releaseUrl.trim() : DEFAULT_RELEASE_URL;
    const apkUrl =
      isSafeHttpsUrl(block?.apkUrl) &&
      block.apkUrl.startsWith('https://github.com/Bwillou1/free-your-tv/releases/') &&
      block.apkUrl.toLowerCase().endsWith('.apk')
        ? block.apkUrl.trim()
        : null;
    const reason = resolveLocalizedReason(block?.reason, locale);

    return {
      currentVersion: APP_VERSION,
      latestVersion,
      minVersion,
      forced,
      releaseUrl,
      apkUrl,
      reason
    };
  } catch {
    return null;
  }
}
