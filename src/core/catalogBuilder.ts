import {
  getWebTvShortcuts,
  type LauncherApp,
  type WebTvShortcut
} from './appProvider';
import { FORK_SOURCES } from '../config/forkSources';
import { validateCustomStreamUrl } from './customStreams';
import { DEMO_CHANNELS, isDemoMode } from './demoMode';
import { getAllLiveChannels, getCatalogSnapshot, type LiveChannel } from './iptvApi';
import { getSecurityPolicy, isFeatureEnabled } from './remoteGate';
import { getStreamRejection } from '../streams/streamGuard';

export type CatalogCategoryId =
  | 'apps'
  | 'shortcuts'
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
  | { kind: 'web'; data: WebTvShortcut }
  | { kind: 'channel'; data: LiveChannel };

export interface CatalogRow {
  id: CatalogCategoryId;
  titleKey: string;
  items: CatalogItem[];
}

const CATEGORY_MAP: Record<Exclude<CatalogCategoryId, 'apps' | 'shortcuts' | 'world'>, readonly string[]> = {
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

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+(hd|sd|uhd|4k|\+1|east|west|atlantic|pacific)$/i, '')
    .trim();
}

const MOVIE_NAME_RE = /\b(cin[eé]ma|movies?|films?|tcm|noovo\s*cin[eé]ma)\b/i;

function resolveCategory(
  apiCategories: string[],
  channelName = ''
): Exclude<CatalogCategoryId, 'apps' | 'shortcuts' | 'world'> {
  if (MOVIE_NAME_RE.test(channelName)) return 'movies';
  for (const [bucket, matchers] of Object.entries(CATEGORY_MAP) as Array<
    [Exclude<CatalogCategoryId, 'apps' | 'shortcuts' | 'world'>, readonly string[]]
  >) {
    if (apiCategories.some((category) => matchers.includes(category.toLowerCase()))) return bucket;
  }
  return 'general';
}

/**
 * Build the multi-category catalog from live API snapshots. No IPTV directory
 * data is bundled; native apps and explicitly labelled web shortcuts are separate rows.
 */
export async function buildMegaCatalog(
  apps: LauncherApp[],
  activeRegion: string,
  locale: string,
  maxPerRow = 0,
  shortcuts: WebTvShortcut[] = getWebTvShortcuts(activeRegion)
): Promise<CatalogRow[]> {
  if (isDemoMode()) {
    const demoBuckets: Record<Exclude<CatalogCategoryId, 'apps' | 'shortcuts' | 'world'>, CatalogItem[]> = {
      news: [],
      general: [],
      movies: [],
      docs: [],
      sports: [],
      music: [],
      kids: []
    };
    for (const channel of DEMO_CHANNELS) {
      demoBuckets[resolveCategory(channel.categories ?? [], channel.name)].push({ kind: 'channel', data: channel });
    }
    return (['news', 'general', 'movies', 'docs', 'sports', 'music', 'kids'] as const)
      .map((id) => ({ id, titleKey: `library.categories.${id}`, items: demoBuckets[id] }))
      .filter((row) => row.items.length > 0);
  }
  const [snapshot, apiChannels] = await Promise.all([getCatalogSnapshot(), getAllLiveChannels()]);
  // Merge optional fork-declared sources through the exact same Stream Shield pipeline.
  const forkChannels: LiveChannel[] = FORK_SOURCES.flatMap((entry, index): LiveChannel[] => {
    const cleanUrl = entry.url.trim();
    const cleanName = entry.name.trim();
    if (!cleanName || validateCustomStreamUrl(cleanUrl) !== null) return [];
    const categories = entry.categories?.length ? entry.categories : ['general'];
    return [
      {
        id: entry.id?.trim() || `fork-${index + 1}`,
        name: cleanName,
        streamUrl: cleanUrl,
        country: (entry.country || activeRegion).toUpperCase(),
        languages: entry.languages?.length ? entry.languages : [LOCALE_TO_ISO3[locale] ?? 'eng'],
        category: categories[0] ?? 'general',
        categories,
        quality: null,
        logo: entry.logo ?? null
      }
    ];
  });
  const channels = [...forkChannels, ...apiChannels];
  // Touch the category snapshot as part of the shared dynamic catalog load. The
  // fixed row ids remain a stable UI contract when upstream adds categories.
  void snapshot.categories;
  const preferredLang = LOCALE_TO_ISO3[locale] ?? 'eng';
  const buckets: Record<Exclude<CatalogCategoryId, 'apps' | 'shortcuts'>, Array<{ score: number; item: LiveChannel }>> = {
    news: [],
    general: [],
    movies: [],
    docs: [],
    sports: [],
    music: [],
    kids: [],
    world: []
  };

  const policy = getSecurityPolicy();
  const blockedCategories = new Set(policy.blockedCategories.map((c) => c.toLowerCase()));
  const blockedCountries = new Set(policy.blockedCountries.map((c) => c.toLowerCase()));

  for (const channel of channels) {
    if (getStreamRejection(channel.streamUrl, channel)) continue;
    if (blockedCountries.has((channel.country || '').toLowerCase())) continue;
    if (
      blockedCategories.size > 0 &&
      (channel.categories ?? []).some((cat) => blockedCategories.has(cat.toLowerCase()))
    ) {
      continue;
    }
    const labels = ((channel as unknown as { labels?: string[] }).labels ?? []).map((l) => l.toLowerCase());
    if (policy.blockGeoBlocked && labels.some((l) => l.includes('geo-blocked'))) continue;
    if (policy.blockNot24x7 && labels.some((l) => l.includes('not 24/7'))) continue;
    const isRegion = channel.country === activeRegion;
    const isLang = channel.languages?.includes(preferredLang) ?? false;
    let score = 0;
    if (isLang) score += 40;
    if (isRegion) score += 30;
    if (isLang && isRegion) score += 35;
    if (channel.logo) score += 10;
    if (isRegion) {
      buckets[resolveCategory(channel.categories ?? [], channel.name)].push({ score, item: channel });
    } else if (channel.logo) {
      buckets.world.push({ score, item: channel });
    }
  }

  const buildChannelRow = (id: Exclude<CatalogCategoryId, 'apps' | 'shortcuts'>): CatalogRow => {
    const entries = buckets[id].sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    const items: CatalogItem[] = [];
    for (const entry of entries) {
      const key = `${entry.item.country}:${normalizeName(entry.item.name)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ kind: 'channel', data: entry.item });
      if (maxPerRow > 0 && items.length >= maxPerRow) break;
    }
    return { id, titleKey: `library.categories.${id}`, items };
  };

  const showWorldRow = isFeatureEnabled('worldRow');
  const rows: CatalogRow[] = [
    buildChannelRow('news'),
    buildChannelRow('general'),
    buildChannelRow('movies'),
    buildChannelRow('docs'),
    buildChannelRow('sports'),
    buildChannelRow('music'),
    buildChannelRow('kids'),
    ...(showWorldRow ? [buildChannelRow('world')] : []),
    {
      id: 'apps',
      titleKey: 'library.categories.apps',
      items: apps.map((data): CatalogItem => ({ kind: 'app', data }))
    },
    {
      id: 'shortcuts',
      titleKey: 'library.categories.shortcuts',
      items: shortcuts.map((data): CatalogItem => ({ kind: 'web', data }))
    }
  ];
  return rows.filter((row) => row.items.length > 0);
}
