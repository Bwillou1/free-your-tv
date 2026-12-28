import type { LauncherApp } from './appProvider';
import type { LiveChannel } from './iptvApi';

export type CatalogCategoryId =
  | 'apps'
  | 'news'
  | 'general'
  | 'movies'
  | 'docs'
  | 'sports'
  | 'music'
  | 'kids'
  | 'world';

export type CatalogItem =
  | { kind: 'app'; data: LauncherApp }
  | { kind: 'channel'; data: LiveChannel };

export interface CatalogRow {
  id: CatalogCategoryId;
  titleKey: string;
  items: CatalogItem[];
}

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
}

const CATEGORY_MAP: Record<Exclude<CatalogCategoryId, 'apps' | 'world'>, readonly string[]> = {
  news: ['news', 'weather', 'business'],
  general: ['general', 'entertainment', 'comedy', 'lifestyle'],
  movies: ['movies', 'series', 'animation'],
  docs: ['documentary', 'science', 'education', 'culture', 'travel'],
  sports: ['sports', 'outdoor', 'auto'],
  music: ['music', 'classic'],
  kids: ['kids', 'family']
};

const LOCALE_TO_ISO3: Record<string, string> = {
  fr: 'fra',
  en: 'eng',
  es: 'spa',
  de: 'deu'
};

let rawCache: {
  channels: ApiChannel[];
  streamByChannel: Map<string, ApiStream>;
  logoByChannel: Map<string, string>;
} | null = null;

async function ensureRawCatalog() {
  if (rawCache) return rawCache;

  const [channelsRes, streamsRes, logosRes] = await Promise.all([
    fetch(`${API_BASE}/channels.json`),
    fetch(`${API_BASE}/streams.json`),
    fetch(`${API_BASE}/logos.json`).catch(() => null)
  ]);

  if (!channelsRes.ok || !streamsRes.ok) {
    throw new Error('Failed to load iptv-org catalog');
  }

  const channels = (await channelsRes.json()) as ApiChannel[];
  const streams = (await streamsRes.json()) as ApiStream[];
  const logos = logosRes && logosRes.ok ? ((await logosRes.json()) as ApiLogo[]) : [];

  const streamByChannel = new Map<string, ApiStream>();
  for (const s of streams) {
    if (!s.channel || !s.url || !s.url.startsWith('https://')) continue;
    if (s.status === 'error') continue;
    if (!streamByChannel.has(s.channel)) {
      streamByChannel.set(s.channel, s);
    }
  }

  const logoByChannel = new Map<string, string>();
  for (const l of logos) {
    if (!l.channel || !l.url || !l.url.startsWith('https://')) continue;
    if (!logoByChannel.has(l.channel)) {
      logoByChannel.set(l.channel, l.url);
    }
  }

  rawCache = { channels, streamByChannel, logoByChannel };
  return rawCache;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+(hd|sd|uhd|4k|\+1|east|west|atlantic|pacific)$/i, '')
    .trim();
}

function resolveCategory(apiCategories: string[]): Exclude<CatalogCategoryId, 'apps' | 'world'> {
  for (const [bucket, matchers] of Object.entries(CATEGORY_MAP) as Array<
    [Exclude<CatalogCategoryId, 'apps' | 'world'>, readonly string[]]
  >) {
    if (apiCategories.some((c) => matchers.includes(c.toLowerCase()))) {
      return bucket;
    }
  }
  return 'general';
}

/**
 * Builds the complete multi-category mega-catalog instantaneously without blocking
 * on live #EXTM3U probes. Streams are verified lazily when played.
 */
export async function buildMegaCatalog(
  apps: LauncherApp[],
  activeRegion: string,
  locale: string,
  maxPerRow = 30
): Promise<CatalogRow[]> {
  const { channels, streamByChannel, logoByChannel } = await ensureRawCatalog();
  const preferredLang = LOCALE_TO_ISO3[locale] ?? 'eng';

  const buckets: Record<CatalogCategoryId, Array<{ score: number; item: LiveChannel }>> = {
    apps: [],
    news: [],
    general: [],
    movies: [],
    docs: [],
    sports: [],
    music: [],
    kids: [],
    world: []
  };

  for (const ch of channels) {
    if (ch.is_nsfw || ch.closed) continue;
    const stream = streamByChannel.get(ch.id);
    if (!stream) continue;

    const logo = ch.logo || logoByChannel.get(ch.id) || null;
    const isRegion = ch.country === activeRegion;
    const isLang = ch.languages?.includes(preferredLang) ?? false;

    let score = 0;
    if (logo) score += 20;
    if (isRegion) score += 16;
    if (isLang) score += 12;

    const liveChannel: LiveChannel = {
      id: ch.id,
      name: ch.name,
      country: ch.country,
      category: ch.categories?.[0] ?? 'general',
      logo,
      streamUrl: stream.url,
      quality: stream.quality ?? null
    };

    if (isRegion || isLang) {
      const cat = resolveCategory(ch.categories ?? []);
      buckets[cat].push({ score, item: liveChannel });
    } else if (logo) {
      buckets.world.push({ score, item: liveChannel });
    }
  }

  const buildChannelRow = (id: CatalogCategoryId): CatalogRow => {
    const entries = buckets[id].sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    const items: CatalogItem[] = [];

    for (const entry of entries) {
      const key = normalizeName(entry.item.name);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ kind: 'channel', data: entry.item });
      if (items.length >= maxPerRow) break;
    }

    return {
      id,
      titleKey: `library.categories.${id}`,
      items
    };
  };

  const rows: CatalogRow[] = [
    {
      id: 'apps',
      titleKey: 'library.categories.apps',
      items: apps.map((data): CatalogItem => ({ kind: 'app', data }))
    },
    buildChannelRow('news'),
    buildChannelRow('general'),
    buildChannelRow('movies'),
    buildChannelRow('docs'),
    buildChannelRow('sports'),
    buildChannelRow('music'),
    buildChannelRow('kids'),
    buildChannelRow('world')
  ];

  return rows.filter((row) => row.items.length > 0);
}
