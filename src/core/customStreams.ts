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

export function loadCustomStreams(): CustomStreamEntry[] {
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
        (item as CustomStreamEntry).acceptedDisclaimer === true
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
