import { getRemoteConfig, isFeatureEnabled, isUrlBlockedByGate } from './remoteGate';

export interface RadioStation {
  id: string;
  name: string;
  countryCode: string;
  language: string;
  tags: string[];
  favicon: string | null;
  streamUrl: string;
  codec: string;
  bitrate: number;
}

const DEFAULT_RADIO_API_BASE = 'https://de1.api.radio-browser.info';
const FETCH_TIMEOUT_MS = 8_000;

interface RawRadioStation {
  stationuuid?: unknown;
  name?: unknown;
  countrycode?: unknown;
  language?: unknown;
  tags?: unknown;
  favicon?: unknown;
  url_resolved?: unknown;
  url?: unknown;
  codec?: unknown;
  bitrate?: unknown;
}

function getRadioApiBase(): string {
  const configured = getRemoteConfig()?.radioApiBase;
  return (configured || DEFAULT_RADIO_API_BASE).replace(/\/+$/, '');
}

function normalizeStation(raw: RawRadioStation): RadioStation | null {
  const id = typeof raw.stationuuid === 'string' ? raw.stationuuid.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const candidateUrl =
    typeof raw.url_resolved === 'string' && raw.url_resolved.startsWith('https://')
      ? raw.url_resolved.trim()
      : typeof raw.url === 'string' && raw.url.startsWith('https://')
        ? raw.url.trim()
        : '';
  if (!id || !name || !candidateUrl) return null;
  if (isUrlBlockedByGate(candidateUrl)) return null;

  const favicon =
    typeof raw.favicon === 'string' && raw.favicon.startsWith('https://')
      ? raw.favicon.trim()
      : null;
  const tags =
    typeof raw.tags === 'string'
      ? raw.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

  return {
    id,
    name,
    countryCode: typeof raw.countrycode === 'string' ? raw.countrycode.trim().toUpperCase() : '',
    language: typeof raw.language === 'string' ? raw.language.trim() : '',
    tags,
    favicon,
    streamUrl: candidateUrl,
    codec: typeof raw.codec === 'string' ? raw.codec.trim().toUpperCase() : '',
    bitrate: typeof raw.bitrate === 'number' && Number.isFinite(raw.bitrate) ? raw.bitrate : 0
  };
}

/**
 * Dynamically query the public Radio Browser API (zero hardcoded audio URLs).
 * Gated behind features.radio in site/config.json (disabled by default in v1.0.x).
 */
export async function fetchRadioStationsByCountry(
  countryCode: string,
  limit = 60,
  signal?: AbortSignal
): Promise<RadioStation[]> {
  if (!isFeatureEnabled('radio')) return [];
  const cc = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return [];

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const clampedLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const endpoint = `${getRadioApiBase()}/json/stations/bycountrycodeexact/${cc}?hidebroken=true&order=votes&reverse=true&limit=${clampedLimit}`;
    const response = await fetch(endpoint, { signal: controller.signal, mode: 'cors' });
    if (!response.ok) return [];
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return [];
    return data
      .map((item) => (item && typeof item === 'object' ? normalizeStation(item as RawRadioStation) : null))
      .filter((station): station is RadioStation => station !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
