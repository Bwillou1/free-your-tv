import type { LiveChannel } from './iptvApi';
import {
  fetchIptvJson,
  fetchIptvText,
  IPTV_ENDPOINTS,
  type GuideSource
} from './iptvClient';

export interface Programme {
  channelId: string;
  title: string;
  description?: string;
  category?: string;
  start: number;
  stop: number;
}

interface ProgrammeCacheEntry {
  at: number;
  programmes: Programme[];
}

const PROGRAMME_CACHE_MS = 5 * 60 * 1000;
const programmeCache = new Map<string, ProgrammeCacheEntry>();

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .trim();
}

function attributes(source: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(["'])(.*?)\2/g;
  for (const match of source.matchAll(pattern)) result[match[1]] = decodeXml(match[3]);
  return result;
}

/** Parse XMLTV's YYYYMMDDHHMMSS ±HHMM and ISO date forms. */
export function parseXmlDate(value: string): number | null {
  const input = value.trim();
  const match = input.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/
  );
  if (!match) {
    const iso = Date.parse(input);
    return Number.isFinite(iso) ? iso : null;
  }
  const [, year, month, day, hour, minute, second, sign, offsetHour, offsetMinute] = match;
  const local = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );
  if (!sign) return local;
  const offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === '-' ? -1 : 1);
  const result = local - offset * 60_000;
  return Number.isFinite(result) ? result : null;
}

function programmeFromFields(
  channelId: string,
  fields: Record<string, unknown>
): Programme | null {
  const start = parseXmlDate(String(fields.start ?? ''));
  const stop = parseXmlDate(String(fields.stop ?? ''));
  const title = typeof fields.title === 'string' ? decodeXml(fields.title) : '';
  if (start === null || stop === null || stop <= start || !title) return null;
  return {
    channelId,
    title,
    description: typeof fields.description === 'string' ? decodeXml(fields.description) : undefined,
    category: typeof fields.category === 'string' ? decodeXml(fields.category) : undefined,
    start,
    stop
  };
}

/** Parse XMLTV without requiring a DOM implementation (Roku/SSR friendly). */
export function parseXmltvGuide(xml: string, channelId: string): Programme[] {
  const programmes: Programme[] = [];
  const pattern = /<programme\b([^>]*)>([\s\S]*?)<\/programme\s*>/gi;
  for (const match of xml.matchAll(pattern)) {
    const attrs = attributes(match[1]);
    if (attrs.channel && attrs.channel !== channelId) continue;
    const body = match[2];
    const titleMatch = body.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
    const descriptionMatch = body.match(/<desc\b[^>]*>([\s\S]*?)<\/desc\s*>/i);
    const categoryMatch = body.match(/<category\b[^>]*>([\s\S]*?)<\/category\s*>/i);
    const programme = programmeFromFields(channelId, {
      start: attrs.start,
      stop: attrs.stop,
      title: titleMatch?.[1],
      description: descriptionMatch?.[1],
      category: categoryMatch?.[1]
    });
    if (programme) programmes.push(programme);
  }
  return programmes.sort((a, b) => a.start - b.start);
}

function inlineProgrammes(guide: GuideSource, channelId: string): Programme[] {
  if (!Array.isArray(guide.programmes)) return [];
  return guide.programmes
    .map((fields) => programmeFromFields(channelId, fields))
    .filter((programme): programme is Programme => Boolean(programme))
    .sort((a, b) => a.start - b.start);
}

function relevantProgrammes(programmes: Programme[], now: number, limit: number): Programme[] {
  const current = programmes.find((programme) => programme.start <= now && programme.stop > now);
  const upcoming = programmes
    .filter((programme) => programme.start >= now)
    .sort((a, b) => a.start - b.start);
  const selected = current ? [current, ...upcoming.filter((programme) => programme !== current)] : upcoming;
  return selected.slice(0, Math.max(1, limit));
}

/**
 * Load guide source metadata and its XMLTV documents on demand. guides.json
 * contains source URLs, not a committed programme schedule.
 */
export async function getProgrammeSchedule(
  channel: LiveChannel | string,
  now = Date.now(),
  limit = 6
): Promise<Programme[]> {
  const channelId = typeof channel === 'string' ? channel : channel.id;
  const feedId = typeof channel === 'string' ? undefined : channel.feed;
  const cached = programmeCache.get(channelId);
  if (cached && now - cached.at <= PROGRAMME_CACHE_MS) {
    return relevantProgrammes(cached.programmes, now, limit);
  }

  let guides: GuideSource[] = [];
  try {
    guides = await fetchIptvJson<GuideSource[]>(IPTV_ENDPOINTS.guides, {
      ttlMs: 12 * 60 * 60 * 1000
    });
  } catch {
    if (cached) return relevantProgrammes(cached.programmes, now, limit);
    return [];
  }

  const candidates = guides.filter(
    (guide) => guide.channel === channelId || (feedId && guide.feed === feedId)
  );
  const programmes: Programme[] = [];
  for (const guide of candidates) {
    programmes.push(...inlineProgrammes(guide, channelId));
    const sources = (guide.sources ?? [])
      .filter((source) => /^https:\/\//i.test(source.url) && !/\.gz(?:\?|$)/i.test(source.url))
      .slice(0, 1);
    for (const source of sources) {
      try {
        const xml = await fetchIptvText(source.url, {
          ttlMs: 30 * 60 * 1000,
          timeoutMs: 3_500
        });
        programmes.push(...parseXmltvGuide(xml, channelId));
      } catch {
        // Ignore CORS-blocked or slow external EPG sources cleanly.
      }
    }
  }

  const unique = new Map<string, Programme>();
  for (const programme of programmes) {
    const key = `${programme.start}:${programme.title}`;
    if (!unique.has(key)) unique.set(key, programme);
  }
  const all = [...unique.values()].sort((a, b) => a.start - b.start);
  programmeCache.set(channelId, { at: now, programmes: all });
  return relevantProgrammes(all, now, limit);
}

export function formatProgrammeTime(programme: Programme, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
      programme.start
    );
  } catch {
    return '';
  }
}
