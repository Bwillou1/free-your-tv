import { getSecurityPolicy, isFeatureEnabled } from './remoteGate';
import { getStreamRejection } from '../streams/streamGuard';

const CUSTOM_STREAMS_KEY = 'fytv_custom_streams_v1';
const MAX_CUSTOM_STREAMS = 100;

export interface CustomStreamEntry {
  id: string;
  name: string;
  url: string;
  addedAt: number;
  acceptedDisclaimer: true;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

const VOD_EXTENSION_RE = /\.(?:mp4|mkv|avi|mov|wmv|flv|webm|m4v)(?:$|[?#])/i;
const STORAGE_HOST_SUFFIXES: readonly string[] = [
  'drive.google.com',
  'mega.nz',
  'dropbox.com',
  'mediafire.com',
  'gofile.io',
  '1fichier.com',
  'pixeldrain.com',
  'rapidgator.net'
];

function isBlockedVodOrStorageUrl(parsed: URL): boolean {
  if (!getSecurityPolicy().blockVodFiles) return false;
  if (VOD_EXTENSION_RE.test(parsed.pathname)) return true;
  const host = parsed.hostname.toLowerCase();
  return STORAGE_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function isAllowedCustomStreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (isPrivateOrLocalHost(parsed.hostname)) return false;
    if (isBlockedVodOrStorageUrl(parsed)) return false;
    return true;
  } catch {
    return false;
  }
}

export function loadCustomStreams(): CustomStreamEntry[] {
  if (!isFeatureEnabled('customStreams')) return [];
  try {
    const raw = localStorage.getItem(CUSTOM_STREAMS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomStreamEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CustomStreamEntry).id === 'string' &&
        typeof (item as CustomStreamEntry).name === 'string' &&
        typeof (item as CustomStreamEntry).url === 'string' &&
        (item as CustomStreamEntry).acceptedDisclaimer === true &&
        isAllowedCustomStreamUrl((item as CustomStreamEntry).url) &&
        !getStreamRejection((item as CustomStreamEntry).url, { name: (item as CustomStreamEntry).name })
    );
  } catch {
    return [];
  }
}

function saveCustomStreams(entries: CustomStreamEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_STREAMS_KEY, JSON.stringify(entries.slice(0, MAX_CUSTOM_STREAMS)));
  } catch {
    // Ignore storage quota issues.
  }
}

export function addCustomStream(
  name: string,
  url: string,
  acceptedDisclaimer: boolean
): { ok: true; entry: CustomStreamEntry } | { ok: false; error: string } {
  if (!isFeatureEnabled('customStreams')) {
    return { ok: false, error: 'Custom streams are currently disabled by remote configuration.' };
  }
  if (!acceptedDisclaimer) {
    return { ok: false, error: 'Disclaimer acceptance is required before adding a custom source.' };
  }
  const cleanName = name.trim().slice(0, 80);
  const cleanUrl = url.trim();
  if (!cleanName) return { ok: false, error: 'Channel name is required.' };
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only HTTPS stream URLs are allowed.' };
    }
    if (isPrivateOrLocalHost(parsed.hostname)) {
      return { ok: false, error: 'Private or local network URLs are not allowed.' };
    }
    if (isBlockedVodOrStorageUrl(parsed)) {
      return { ok: false, error: 'Static video files and cloud storage links are not allowed.' };
    }
  } catch {
    return { ok: false, error: 'Invalid URL.' };
  }

  // User-added sources still pass through the global gatekeeper and blocklist.
  const rejection = getStreamRejection(cleanUrl, { name: cleanName });
  if (rejection) {
    return { ok: false, error: 'This channel or domain is blocked by the active shield.' };
  }

  const entry: CustomStreamEntry = {
    id: `custom-${Date.now()}`,
    name: cleanName,
    url: cleanUrl,
    addedAt: Date.now(),
    acceptedDisclaimer: true
  };
  const next = [entry, ...loadCustomStreams()];
  saveCustomStreams(next);
  return { ok: true, entry };
}

export function removeCustomStream(id: string): void {
  saveCustomStreams(loadCustomStreams().filter((item) => item.id !== id));
}

export function clearCustomStreams(): void {
  try {
    localStorage.removeItem(CUSTOM_STREAMS_KEY);
  } catch {
    // Ignore storage errors.
  }
}
