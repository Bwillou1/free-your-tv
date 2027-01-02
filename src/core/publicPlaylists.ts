import { getStreamRejection } from '../streams/streamGuard';
import { isAllowedStreamDestinationUrl } from '../streams/streamDestination';
import type { LiveChannel } from './iptvApi';

interface PlaylistCacheEntry {
  at: number;
  channels: LiveChannel[];
}

const PLAYLIST_CACHE_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

const playlistCache = new Map<string, PlaylistCacheEntry>();
const playlistRequests = new Map<string, Promise<LiveChannel[]>>();

const FREE_TV_GROUP_BY_COUNTRY: Record<string, string> = {
  CA: 'canada',
  US: 'usa',
  MX: 'mexico',
  FR: 'france',
  BE: 'belgium',
  CH: 'switzerland',
  GB: 'united kingdom',
  DE: 'germany',
  AT: 'austria',
  ES: 'spain'
};

const FRENCH_NAME_RE =
  /\b(noovo|ici|tva|savoir|qu[eé]bec|t[eé]l[eé]|cin[eé]ma|com[eé]dies|t[eé]l[eé]r[eé]alit[eé]s|fran[cç]ais|french|cpac\s*\(fr\)|montr[eé]al|tv5|unis|ami-t[eé]l[eé]|\(fr\))\b/i;

/**
 * Public CORS-enabled directory URLs (zero hardcoded video stream URLs).
 * These point strictly to community-maintained playlist indexes.
 */
function getPublicPlaylistUrls(countryCode: string): Array<{ url: string; source: string; lang: string; groupFilter?: string }> {
  const cc = countryCode.toLowerCase();
  const upper = countryCode.toUpperCase();
  // iptv-org names the United Kingdom stream file uk.m3u instead of gb.m3u.
  const streamFile = cc === 'gb' ? 'uk' : cc;
  const defaultLang =
    cc === 'fr' ? 'fra' : cc === 'de' || cc === 'at' ? 'deu' : cc === 'es' || cc === 'mx' ? 'spa' : 'eng';
  const urls: Array<{ url: string; source: string; lang: string; groupFilter?: string }> = [
    {
      url: `https://raw.githubusercontent.com/iptv-org/iptv/master/streams/${streamFile}.m3u`,
      source: 'iptv-org',
      lang: defaultLang
    }
  ];
  const freeTvGroup = FREE_TV_GROUP_BY_COUNTRY[upper];
  if (freeTvGroup) {
    urls.push({
      url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8',
      source: 'free-tv',
      lang: defaultLang,
      groupFilter: freeTvGroup
    });
  }
  return urls;
}

function extractAttr(line: string, name: string): string {
  const pattern = new RegExp(`${name}="([^"]*)"`, 'i');
  const match = line.match(pattern);
  return match?.[1]?.trim() ?? '';
}

function mapGroupToCategory(group: string, name: string): string {
  const text = `${group} ${name}`.toLowerCase();
  if (/\b(news|info|weather|business|politics)\b/.test(text)) return 'news';
  if (/\b(sport|fight|nfl|nhl|nba|mlb|soccer|racing|outdoor)\b/.test(text)) return 'sports';
  if (/\b(kid|child|family|cartoon|animation|nick|disney)\b/.test(text)) return 'kids';
  if (/\b(movie|film|cinema|cine|drama|action|thriller|horror|sci-fi|western)\b/.test(text)) return 'movies';
  if (/\b(doc|nature|science|history|crime|education|travel|culture)\b/.test(text)) return 'documentary';
  if (/\b(music|concert|jazz|rock|hits|karaoke|pop|vevo|stingray)\b/.test(text)) return 'music';
  return 'general';
}

function cleanChannelTitle(raw: string): string {
  return raw
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*\((?:\d+p|hd|sd|uhd|4k|geo-blocked|not 24\/7)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePublicM3u(
  text: string,
  countryCode: string,
  source: string,
  defaultLang: string,
  groupFilter?: string
): LiveChannel[] {
  const lines = text.split(/\r?\n/);
  const result: LiveChannel[] = [];
  let pendingInfo: string | null = null;
  let pendingSkip = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      pendingInfo = line;
      pendingSkip = /\blicense_(?:type|key)\b/i.test(line);
      continue;
    }
    if (line.startsWith('#KODIPROP') || /\blicense_(?:type|key)\b/i.test(line)) {
      // Skip entries declaring DRM or external license directives.
      pendingSkip = true;
      continue;
    }
    if (line.startsWith('#EXTVLCOPT')) {
      // Skip streams requiring custom referer/user-agent headers unsupported by browsers.
      pendingSkip = true;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (!pendingInfo || pendingSkip) {
      pendingInfo = null;
      pendingSkip = false;
      continue;
    }
    const streamUrl = line;
    const info = pendingInfo;
    pendingInfo = null;
    pendingSkip = false;

    if (!isAllowedStreamDestinationUrl(streamUrl)) continue;
    const tvgId = extractAttr(info, 'tvg-id');
    // For iptv-org streams/*.m3u, only supplement unmapped entries (tvg-id="");
    // mapped channels already come enriched from iptv-org/api.
    if (source === 'iptv-org' && tvgId) continue;

    const commaIdx = info.lastIndexOf(',');
    const rawTitle = commaIdx >= 0 ? info.slice(commaIdx + 1) : extractAttr(info, 'tvg-name');
    const name = cleanChannelTitle(rawTitle);
    if (!name) continue;

    const logoRaw = extractAttr(info, 'tvg-logo');
    const logo = logoRaw.startsWith('https://') && isAllowedStreamDestinationUrl(logoRaw) ? logoRaw : null;
    const group = extractAttr(info, 'group-title');
    if (groupFilter && group.toLowerCase() !== groupFilter) continue;
    const category = mapGroupToCategory(group, name);
    const idSlug = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `${source}:${tvgId || idSlug}.${countryCode.toLowerCase()}`;
    const lang = FRENCH_NAME_RE.test(`${name} ${rawTitle}`) ? 'fra' : defaultLang;

    const channel: LiveChannel = {
      id,
      name,
      country: countryCode.toUpperCase(),
      category,
      languages: [lang],
      categories: [category],
      logo,
      streamUrl,
      quality: null
    };
    if (!getStreamRejection(streamUrl, channel)) {
      result.push(channel);
    }
  }
  return result;
}

async function fetchOnePlaylist(
  url: string,
  countryCode: string,
  source: string,
  defaultLang: string,
  groupFilter?: string
): Promise<LiveChannel[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, mode: 'cors' });
    if (!response.ok) return [];
    const text = await response.text();
    if (!text.includes('#EXTM3U')) return [];
    return parsePublicM3u(text, countryCode, source, defaultLang, groupFilter);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dynamically fetch and cache supplemental public channels from unmapped
 * iptv-org entries (no rights or territorial authorization is verified by this
 * module).
 */
export async function getSupplementalPublicChannels(countryCode: string): Promise<LiveChannel[]> {
  const code = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return [];

  const cached = playlistCache.get(code);
  if (cached && Date.now() - cached.at <= PLAYLIST_CACHE_MS) {
    return cached.channels.filter((ch) => !getStreamRejection(ch.streamUrl, ch));
  }

  const existing = playlistRequests.get(code);
  if (existing) return existing;

  const request = (async () => {
    try {
      const sources = getPublicPlaylistUrls(code);
      const lists = await Promise.all(
        sources.map((entry) => fetchOnePlaylist(entry.url, code, entry.source, entry.lang, entry.groupFilter))
      );
      const merged: LiveChannel[] = [];
      const seen = new Set<string>();
      for (const list of lists) {
        for (const channel of list) {
          const key = channel.name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(channel);
        }
      }
      playlistCache.set(code, { at: Date.now(), channels: merged });
      return merged;
    } catch {
      return cached?.channels ?? [];
    } finally {
      playlistRequests.delete(code);
    }
  })();

  playlistRequests.set(code, request);
  return request;
}
