/**
 * Dynamic client for the public iptv-org/api.
 * Fetches channels, streams, and logos dynamically.
 * No video stream URLs are hardcoded in this repository.
 */

const API_BASE = 'https://iptv-org.github.io/api';

interface ApiChannel {
  id: string;
  name: string;
  country: string;
  languages?: string[];
  categories?: string[];
  is_nsfw?: boolean;
  closed?: string | null;
  logo?: string | null;
}

interface ApiStream {
  channel: string | null;
  url: string;
  quality?: string | null;
  status?: string | null;
}

interface ApiLogo {
  channel: string;
  url: string;
  width?: number;
  height?: number;
  format?: string;
}

export interface LiveChannel {
  id: string;
  name: string;
  country: string;
  category: string;
  logo: string | null;
  streamUrl: string;
  quality: string | null;
}

const LOCALE_TO_ISO3: Record<string, string> = {
  fr: 'fra',
  en: 'eng',
  es: 'spa',
  de: 'deu'
};

let cachedChannels: ApiChannel[] | null = null;
let cachedStreams: ApiStream[] | null = null;
let cachedLogos: Map<string, string> | null = null;

async function fetchJson<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${API_BASE}/${endpoint}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${endpoint}: ${response.status}`);
  }
  return (await response.json()) as T;
}

async function ensureCatalog(): Promise<{
  channels: ApiChannel[];
  streams: ApiStream[];
  logos: Map<string, string>;
}> {
  if (!cachedChannels || !cachedStreams || !cachedLogos) {
    const [channels, streams, logoEntries] = await Promise.all([
      fetchJson<ApiChannel[]>('channels.json'),
      fetchJson<ApiStream[]>('streams.json'),
      fetchJson<ApiLogo[]>('logos.json').catch(() => [] as ApiLogo[])
    ]);

    const logoMap = new Map<string, string>();
    for (const entry of logoEntries) {
      if (!entry.channel || !entry.url) continue;
      if (!entry.url.startsWith('https://')) continue;
      if (!logoMap.has(entry.channel)) {
        logoMap.set(entry.channel, entry.url);
      }
    }

    cachedChannels = channels;
    cachedStreams = streams;
    cachedLogos = logoMap;
  }
  return { channels: cachedChannels, streams: cachedStreams, logos: cachedLogos };
}

function scoreChannel(ch: ApiChannel, preferredLang: string, hasLogo: boolean): number {
  let score = 0;
  if (hasLogo) score += 20;
  if (ch.languages?.includes(preferredLang)) score += 15;
  const cat = ch.categories?.[0] ?? '';
  if (cat === 'news' || cat === 'general' || cat === 'public') score += 8;
  return score;
}

/**
 * Returns candidate public HLS channels for the given ISO country code,
 * prioritizing channels with real logos matching the active UI language.
 */
export async function getCandidateChannelsByRegion(
  regionCode: string,
  locale = 'en',
  limit = 45
): Promise<LiveChannel[]> {
  const { channels, streams, logos } = await ensureCatalog();
  const preferredLang = LOCALE_TO_ISO3[locale] ?? 'eng';

  const streamByChannel = new Map<string, ApiStream>();
  for (const stream of streams) {
    if (!stream.channel || !stream.url) continue;
    if (!stream.url.startsWith('https://')) continue;
    if (stream.status === 'error') continue;
    if (!streamByChannel.has(stream.channel)) {
      streamByChannel.set(stream.channel, stream);
    }
  }

  const scored: Array<{ score: number; item: LiveChannel }> = [];
  const seenNames = new Set<string>();
  for (const ch of channels) {
    if (ch.country !== regionCode) continue;
    if (ch.is_nsfw || ch.closed) continue;
    const stream = streamByChannel.get(ch.id);
    if (!stream) continue;

    // Deduplicate channels that share the same normalized name (e.g. regional CityNews duplicates).
    const normalizedName = ch.name
      .toLowerCase()
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s+(hd|sd|uhd|4k|\+1|east|west|atlantic|pacific)$/i, '')
      .trim();
    if (seenNames.has(normalizedName)) continue;
    seenNames.add(normalizedName);

    const logoUrl = ch.logo || logos.get(ch.id) || null;
    scored.push({
      score: scoreChannel(ch, preferredLang, Boolean(logoUrl)),
      item: {
        id: ch.id,
        name: ch.name,
        country: ch.country,
        category: ch.categories?.[0] ?? '',
        logo: logoUrl,
        streamUrl: stream.url,
        quality: stream.quality ?? null
      }
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
