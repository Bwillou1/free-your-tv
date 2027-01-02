import { getStreamRejection } from '../streams/streamGuard';
import { isAllowedStreamDestinationUrl } from '../streams/streamDestination';
import { getPriorityChannelBoost } from '../config/priorityChannels';
import { getSupplementalPublicChannels } from './publicPlaylists';
import {
  fetchIptvJson,
  IPTV_ENDPOINTS,
  loadCatalogSnapshot,
  type ApiChannel,
  type ApiFeed,
  type ApiLogo,
  type ApiStream,
  type CatalogSnapshot,
  type GuideSource
} from './iptvClient';

/** A channel enriched with the public feed metadata needed for local ranking. */
export interface LiveChannel {
  id: string;
  name: string;
  country: string;
  category: string;
  languages?: string[];
  categories?: string[];
  logo: string | null;
  streamUrl: string;
  quality: string | null;
  feed?: string;
  broadcastArea?: string[];
  timezones?: string[];
}

export interface RegionHint {
  country?: string;
  subdivision?: string;
  city?: string;
  timezone?: string;
}

export interface RemoteCatalogFilters {
  country?: string;
  language?: string;
  category?: string;
  query?: string;
  limit?: number;
  region?: RegionHint;
}

export interface RemoteFilterOptions {
  countries: string[];
  languages: string[];
  categories: string[];
}

const LOCALE_TO_ISO3: Record<string, string> = {
  fr: 'fra',
  en: 'eng',
  es: 'spa',
  de: 'deu'
};

const SNAPSHOT_TTL_MS = 6 * 60 * 60 * 1000;
let cachedSnapshot: CatalogSnapshot | null = null;
let cachedSnapshotAt = 0;
let catalogRequest: Promise<CatalogSnapshot> | null = null;

export function getCatalogSnapshot(force = false): Promise<CatalogSnapshot> {
  if (cachedSnapshot && !force && Date.now() - cachedSnapshotAt <= SNAPSHOT_TTL_MS) {
    return Promise.resolve(cachedSnapshot);
  }
  if (catalogRequest && !force) return catalogRequest;
  const request: Promise<CatalogSnapshot> = loadCatalogSnapshot(force ? { force: true } : {})
    .then((snapshot) => {
      if (catalogRequest === request) {
        cachedSnapshot = snapshot;
        cachedSnapshotAt = Date.now();
        catalogRequest = null;
      }
      return snapshot;
    })
    .catch((error: unknown) => {
      if (catalogRequest === request) catalogRequest = null;
      throw error;
    });
  catalogRequest = request;
  return request;
}

function preferredLanguage(snapshot: CatalogSnapshot, locale: string, regionCode: string): string {
  const normalized = locale.toLowerCase();
  const match = snapshot.locales.find((entry) => {
    const code = entry.code.toLowerCase();
    return (
      (code === normalized || code.startsWith(`${normalized}-`)) &&
      (!entry.country || !regionCode || entry.country === regionCode)
    );
  });
  return match?.language ?? LOCALE_TO_ISO3[normalized] ?? 'eng';
}

function streamPreference(stream: ApiStream): number {
  const feed = (stream.feed ?? '').toUpperCase();
  if (feed === 'CBFTDT') return 100; // ICI Tele Montreal (main QC feed)
  if (feed === 'CBVTDT') return 90;  // ICI Tele Quebec City
  if (feed === 'CBOFTDT') return 80; // ICI Tele Ottawa/Gatineau
  if (feed.endsWith('MAIN')) return 70;
  return 0;
}

function streamMap(streams: ApiStream[]): Map<string, ApiStream> {
  const result = new Map<string, ApiStream>();
  for (const stream of streams) {
    if (!stream.channel || !stream.url || !isAllowedStreamDestinationUrl(stream.url)) continue;
    if (stream.status === 'error') continue;
    const existing = result.get(stream.channel);
    if (!existing || streamPreference(stream) > streamPreference(existing)) {
      result.set(stream.channel, stream);
    }
  }
  return result;
}

function logoMap(logos: ApiLogo[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const logo of logos) {
    if (!logo.channel || !logo.url?.startsWith('https://') || !isAllowedStreamDestinationUrl(logo.url)) continue;
    if (!result.has(logo.channel)) result.set(logo.channel, logo.url);
  }
  return result;
}

function feedMap(feeds: ApiFeed[]): Map<string, ApiFeed> {
  const result = new Map<string, ApiFeed>();
  for (const feed of feeds) {
    if (!feed.channel) continue;
    const current = result.get(feed.channel);
    if (!current || (feed.is_main === true && current.is_main !== true)) result.set(feed.channel, feed);
  }
  return result;
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+(hd|sd|uhd|4k|\+1|east|west|atlantic|pacific)$/i, '')
    .trim();
}

function areaMatches(area: string[] | undefined, kind: 's' | 'c' | 'ct', code: string | undefined): boolean {
  if (!code || !area) return false;
  const normalized = code.toUpperCase();
  return area.some((entry) => entry.toUpperCase() === `${kind}/${normalized}`);
}

function toLiveChannel(
  channel: ApiChannel,
  stream: ApiStream,
  logos: Map<string, string>,
  feeds: Map<string, ApiFeed>
): LiveChannel {
  const feed = feeds.get(channel.id);
  const languages = [...new Set([...(channel.languages ?? []), ...(feed?.languages ?? [])])];
  return {
    id: channel.id,
    name: channel.name,
    country: channel.country,
    category: channel.categories?.[0] ?? '',
    languages,
    categories: channel.categories ?? [],
    logo: channel.logo || logos.get(channel.id) || null,
    streamUrl: stream.url,
    quality: stream.quality ?? null,
    feed: stream.feed ?? feed?.id,
    broadcastArea: feed?.broadcast_area ?? [],
    timezones: feed?.timezones ?? []
  };
}

function scoreChannel(
  channel: LiveChannel,
  regionCode: string,
  language: string,
  localeCountry: string | null,
  region?: RegionHint
): number {
  let score = 0;
  const matchesLanguage = Boolean(language && channel.languages?.includes(language));
  const matchesCountry =
    channel.country === regionCode || Boolean(region?.country && channel.country === region.country);

  if (matchesCountry) {
    score += getPriorityChannelBoost(channel.country, channel.name);
  }
  if (matchesLanguage) score += 140;
  if (channel.country === regionCode) score += 90;
  if (region?.country && channel.country === region.country) score += 60;
  if (matchesLanguage && matchesCountry) score += 60;
  if (localeCountry && channel.country === localeCountry) score += 25;
  if (areaMatches(channel.broadcastArea, 's', region?.subdivision)) score += 45;
  if (areaMatches(channel.broadcastArea, 'c', region?.country)) score += 15;
  if (areaMatches(channel.broadcastArea, 'ct', region?.city)) score += 35;
  if (region?.timezone && channel.timezones?.includes(region.timezone)) score += 15;
  if (channel.logo) score += 15;
  const cats = channel.categories ?? [];
  if (cats.includes('religious') || /\b(evangile|évangile|gospel|church|eglise|église)\b/i.test(channel.name)) {
    score -= 250;
  } else if (['news', 'general', 'public'].includes(channel.category)) {
    score += 25;
  } else if (
    ['entertainment', 'education', 'culture', 'sports', 'movies', 'documentary', 'science'].includes(
      channel.category
    )
  ) {
    score += 12;
  }
  return score;
}

function localeCountry(locale: string, regionCode: string): string | null {
  const parts = locale.split('-');
  if (parts.length > 1 && /^[A-Za-z]{2}$/.test(parts[1])) return parts[1].toUpperCase();
  return regionCode || null;
}

/** Return every usable public channel with feed metadata for catalog builders. */
export async function getAllLiveChannels(): Promise<LiveChannel[]> {
  const snapshot = await getCatalogSnapshot();
  const streams = streamMap(snapshot.streams);
  const logos = logoMap(snapshot.logos);
  const feeds = feedMap(snapshot.feeds);
  const result: LiveChannel[] = [];
  for (const channel of snapshot.channels) {
    if (channel.is_nsfw || channel.closed) continue;
    const stream = streams.get(channel.id);
    if (!stream) continue;
    const item = toLiveChannel(channel, stream, logos, feeds);
    if (!getStreamRejection(item.streamUrl, item)) result.push(item);
  }
  return result;
}

/**
 * Returns relevant public HLS candidates. Country and language are ranking
 * signals, not hard filters, so a French-Canadian viewer also sees relevant
 * francophone channels from other countries after the Canadian local ones.
 */
export async function getCandidateChannelsByRegion(
  regionCode: string,
  locale = 'en',
  limit = 45,
  region?: RegionHint
): Promise<LiveChannel[]> {
  const [snapshot, supplemental] = await Promise.all([
    getCatalogSnapshot(),
    getSupplementalPublicChannels(regionCode)
  ]);
  const streams = streamMap(snapshot.streams);
  const logos = logoMap(snapshot.logos);
  const feeds = feedMap(snapshot.feeds);
  const language = preferredLanguage(snapshot, locale, regionCode);
  const countryFromLocale = localeCountry(locale, regionCode);
  const seen = new Set<string>();
  const scored: Array<{ score: number; index: number; item: LiveChannel }> = [];

  for (const [index, channel] of snapshot.channels.entries()) {
    if (channel.is_nsfw || channel.closed) continue;
    const stream = streams.get(channel.id);
    if (!stream) continue;
    const item = toLiveChannel(channel, stream, logos, feeds);
    if (getStreamRejection(item.streamUrl, item)) continue;
    const key = `${channel.country}:${normalizeName(channel.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    scored.push({ score: scoreChannel(item, regionCode, language, countryFromLocale, region), index, item });
  }

  for (const [offset, item] of supplemental.entries()) {
    if (getStreamRejection(item.streamUrl, item)) continue;
    const key = `${item.country}:${normalizeName(item.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    scored.push({
      score: scoreChannel(item, regionCode, language, countryFromLocale, region),
      index: snapshot.channels.length + offset,
      item
    });
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.item);
}

export async function getRemoteFilterOptions(): Promise<RemoteFilterOptions> {
  const snapshot = await getCatalogSnapshot();
  const countries = new Set<string>();
  const languages = new Set<string>();
  const categories = new Set<string>();
  for (const channel of snapshot.channels) {
    if (channel.is_nsfw || channel.closed) continue;
    if (channel.country) countries.add(channel.country);
    channel.languages?.forEach((language) => languages.add(language));
    channel.categories?.forEach((category) => categories.add(category));
  }
  for (const feed of snapshot.feeds) feed.languages?.forEach((language) => languages.add(language));
  for (const locale of snapshot.locales) {
    if (locale.country) countries.add(locale.country);
    if (locale.language) languages.add(locale.language);
  }
  snapshot.categories.forEach((category) => categories.add(category.id));
  return {
    countries: [...countries].sort((a, b) => a.localeCompare(b)),
    languages: [...languages].sort((a, b) => a.localeCompare(b)),
    categories: [...categories].sort((a, b) => a.localeCompare(b))
  };
}

/** Returns public catalog channels with a usable HTTPS stream for the remote picker. */
export async function getRemoteChannels(filters: RemoteCatalogFilters = {}): Promise<LiveChannel[]> {
  const snapshot = await getCatalogSnapshot();
  const streams = streamMap(snapshot.streams);
  const logos = logoMap(snapshot.logos);
  const feeds = feedMap(snapshot.feeds);
  const query = filters.query?.trim().toLowerCase() ?? '';
  const items: LiveChannel[] = [];

  for (const channel of snapshot.channels) {
    if (channel.is_nsfw || channel.closed) continue;
    if (filters.country && filters.country !== 'all' && channel.country !== filters.country) continue;
    if (filters.language && filters.language !== 'all' && !channel.languages?.includes(filters.language)) {
      // Feed languages are authoritative when channels.json does not repeat them.
      const feed = feeds.get(channel.id);
      if (!feed?.languages?.includes(filters.language)) continue;
    }
    if (filters.category && filters.category !== 'all' && !channel.categories?.includes(filters.category)) continue;
    const stream = streams.get(channel.id);
    if (!stream) continue;
    const item = toLiveChannel(channel, stream, logos, feeds);
    if (getStreamRejection(item.streamUrl, item)) continue;
    if (
      query &&
      !channel.name.toLowerCase().includes(query) &&
      !channel.country.toLowerCase().includes(query) &&
      !item.category.toLowerCase().includes(query)
    ) {
      continue;
    }
    items.push(item);
  }

  const region = filters.region;
  if (region) {
    const language = preferredLanguage(snapshot, 'en', region.country ?? '');
    items.sort(
      (a, b) =>
        scoreChannel(b, region.country ?? '', language, null, region) -
          scoreChannel(a, region.country ?? '', language, null, region) ||
        a.name.localeCompare(b.name)
    );
  } else {
    items.sort((a, b) => a.name.localeCompare(b.name));
  }
  return items.slice(0, filters.limit ?? 500);
}

/** Guide source metadata is fetched on demand; programmes are parsed by epg.ts. */
export async function getGuideSources(): Promise<GuideSource[]> {
  return fetchIptvJson<GuideSource[]>(IPTV_ENDPOINTS.guides);
}
