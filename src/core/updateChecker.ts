import type { Locale } from '../i18n';
import { fetchVerifiedRemoteConfig } from './remoteGate';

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

/** Strict release-APK shape: /Bwillou1/free-your-tv/releases/download/<tag>/<file>.apk */
function isSafeReleaseApkUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') return false;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
  if (parsed.port !== '' && parsed.port !== '443') return false;
  const segments = parsed.pathname.split('/').filter((segment) => segment.length > 0);
  if (segments.length !== 6) return false;
  const [owner, repo, releases, download, tag, file] = segments;
  return (
    owner === 'Bwillou1' &&
    repo === 'free-your-tv' &&
    releases === 'releases' &&
    download === 'download' &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(tag) &&
    tag !== '.' &&
    tag !== '..' &&
    file.toLowerCase().endsWith('.apk') &&
    !file.includes('..')
  );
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
    // Only the Ed25519-signed remote config may drive update prompts (F3).
    const verified = await fetchVerifiedRemoteConfig();
    if (!verified.ok || !verified.config) return null;
    const config = verified.config as RawConfig;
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
    const apkUrl = isSafeReleaseApkUrl(block?.apkUrl) ? block.apkUrl.trim() : null;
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
