import type { LiveChannel } from './iptvApi';
import { isFeatureEnabled } from './remoteGate';

export interface Programme {
  channelId: string;
  title: string;
  description?: string;
  category?: string;
  start: number;
  stop: number;
}

interface CountryGuideIndex {
  at: number;
  byName: Map<string, string[]>;
  byId: Map<string, Programme[]>;
}

const SUPPORTED_EPG_PW_COUNTRIES = new Set(['CA', 'US', 'FR', 'GB', 'DE', 'ES']);
const COUNTRY_CACHE_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12_000;

const countryCache = new Map<string, CountryGuideIndex>();
const countryRequests = new Map<string, Promise<CountryGuideIndex | null>>();

// Hard cap (~5 MB) for downloaded XMLTV feeds to protect TV storage/memory.
const MAX_EPG_BYTES = 5 * 1024 * 1024;

const CHANNEL_ALIASES: Record<string, string[]> = {
  lcn: ['le canal nouvelles tva', 'lcn'],
  'ici rdi': ['ici rdi', 'rdi'],
  'ici radio canada tele': ['ici radio canada', 'radio canada', 'cbft'],
  'cbc news network': ['cbc news network', 'cbc news']
};

function stripXmlTags(input: string): string {
  let out = input;
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(/<[^>]*>/g, '');
  }
  return out.replace(/[<>]/g, '');
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const cp = Number(code);
      return Number.isInteger(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => {
      const cp = Number.parseInt(code, 16);
      return Number.isInteger(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function decodeXml(value: string): string {
  const withoutCdata = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Decode entities FIRST, then strip any tags (including tags recreated by
  // encoded entities such as &lt;script&gt;), so decoded markup can never
  // re-enter the DOM as an element.
  return stripXmlTags(decodeEntities(withoutCdata)).trim();
}

function attributes(source: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(["'])(.*?)\2/g;
  for (const match of source.matchAll(pattern)) result[match[1]] = decodeXml(match[3]);
  return result;
}

function normalizeMatchName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(hd|sd|uhd|fhd|4k|hdtv|dt|tv|canadian|feed|east|west|pacific|atlantic|plus|\+1)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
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

function indexXmltv(xml: string, now: number): CountryGuideIndex {
  const byName = new Map<string, string[]>();
  const byId = new Map<string, Programme[]>();

  const channelPattern = /<channel\b([^>]*)>([\s\S]*?)<\/channel\s*>/gi;
  for (const match of xml.matchAll(channelPattern)) {
    const attrs = attributes(match[1]);
    const id = attrs.id;
    if (!id) continue;
    const displayMatches = match[2].matchAll(/<display-name\b[^>]*>([\s\S]*?)<\/display-name\s*>/gi);
    for (const dm of displayMatches) {
      const normalized = normalizeMatchName(decodeXml(dm[1]));
      if (!normalized) continue;
      const list = byName.get(normalized);
      if (!list) byName.set(normalized, [id]);
      else if (!list.includes(id)) list.push(id);
    }
  }

  // Only keep programmes relevant to the next 24h to stay light in memory.
  const minStop = now - 60_000;
  const maxStart = now + 24 * 60 * 60 * 1000;
  const progPattern = /<programme\b([^>]*)>([\s\S]*?)<\/programme\s*>/gi;
  for (const match of xml.matchAll(progPattern)) {
    const attrs = attributes(match[1]);
    const id = attrs.channel;
    if (!id) continue;
    const start = parseXmlDate(attrs.start ?? '');
    const stop = parseXmlDate(attrs.stop ?? '');
    if (start === null || stop === null || stop <= minStop || start >= maxStart || stop <= start) {
      continue;
    }
    const body = match[2];
    const titleMatch = body.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
    const title = titleMatch?.[1] ? decodeXml(titleMatch[1]) : '';
    if (!title) continue;
    const descMatch = body.match(/<desc\b[^>]*>([\s\S]*?)<\/desc\s*>/i);
    const catMatch = body.match(/<category\b[^>]*>([\s\S]*?)<\/category\s*>/i);
    const entry: Programme = {
      channelId: id,
      title,
      description: descMatch?.[1] ? decodeXml(descMatch[1]) : undefined,
      category: catMatch?.[1] ? decodeXml(catMatch[1]) : undefined,
      start,
      stop
    };
    const bucket = byId.get(id);
    if (!bucket) byId.set(id, [entry]);
    else bucket.push(entry);
  }

  for (const bucket of byId.values()) bucket.sort((a, b) => a.start - b.start);
  return { at: now, byName, byId };
}

async function loadCountryIndex(countryCode: string): Promise<CountryGuideIndex | null> {
  const code = countryCode.toUpperCase();
  if (!SUPPORTED_EPG_PW_COUNTRIES.has(code)) return null;

  const cached = countryCache.get(code);
  if (cached && Date.now() - cached.at <= COUNTRY_CACHE_MS) return cached;

  const existing = countryRequests.get(code);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(`https://epg.pw/xmltv/epg_${code}.xml`, {
        signal: controller.signal,
        mode: 'cors'
      });
      if (!response.ok) return null;
      const declaredLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_EPG_BYTES) return cached ?? null;
      const reader = response.body?.getReader();
      let xml = '';
      if (reader) {
        const decoder = new TextDecoder();
        let bytes = 0;
        let truncated = false;
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          bytes += chunk.byteLength;
          if (bytes > MAX_EPG_BYTES) {
            truncated = true;
            await reader.cancel();
            break;
          }
          xml += decoder.decode(chunk, { stream: true });
          if (xml.length > MAX_EPG_BYTES) {
            truncated = true;
            await reader.cancel();
            break;
          }
        }
        if (!truncated) xml += decoder.decode();
      } else {
        xml = await response.text();
        if (xml.length > MAX_EPG_BYTES) return cached ?? null;
      }
      if (xml.length > MAX_EPG_BYTES || !xml.includes('<programme')) return cached ?? null;
      const index = indexXmltv(xml, Date.now());
      countryCache.set(code, index);
      return index;
    } catch {
      return cached ?? null;
    } finally {
      clearTimeout(timer);
      countryRequests.delete(code);
    }
  })();

  countryRequests.set(code, promise);
  return promise;
}

function findMatchingIds(index: CountryGuideIndex, channel: LiveChannel | string): string[] {
  const rawName = typeof channel === 'string' ? channel : channel.name;
  const rawId = typeof channel === 'string' ? channel : channel.id;
  const normalized = normalizeMatchName(rawName);
  const candidates = new Set<string>([normalized]);
  if (CHANNEL_ALIASES[normalized]) {
    for (const alias of CHANNEL_ALIASES[normalized]) candidates.add(alias);
  }
  const idBase = normalizeMatchName(rawId.split('.')[0] ?? '');
  if (idBase) candidates.add(idBase);

  for (const key of candidates) {
    const exact = index.byName.get(key);
    if (exact && exact.length > 0) return exact;
  }

  for (const key of candidates) {
    if (key.length < 3) continue;
    for (const [name, ids] of index.byName.entries()) {
      if (name === key || name.startsWith(`${key} `) || name.includes(` ${key} `) || name.endsWith(` ${key}`)) {
        return ids;
      }
    }
  }
  return [];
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
 * Load live TV schedules directly from the public CORS-enabled epg.pw XMLTV feeds.
 * Each country file is fetched once, indexed in memory, and queried instantaneously.
 */
export async function getProgrammeSchedule(
  channel: LiveChannel | string,
  now = Date.now(),
  limit = 6
): Promise<Programme[]> {
  if (!isFeatureEnabled('epg')) return [];
  const country = typeof channel === 'string' ? 'CA' : (channel.country || 'CA').toUpperCase();
  const index = await loadCountryIndex(country);
  if (!index) return [];

  const ids = findMatchingIds(index, channel);
  if (ids.length === 0) return [];

  const merged: Programme[] = [];
  const seen = new Set<string>();
  const overlapsExisting = (candidate: Programme): boolean =>
    merged.some((existing) => candidate.start < existing.stop && candidate.stop > existing.start);

  for (const id of ids.slice(0, 2)) {
    const list = index.byId.get(id);
    if (!list) continue;
    for (const p of list) {
      const key = `${p.start}:${p.title}`;
      if (seen.has(key) || overlapsExisting(p)) continue;
      seen.add(key);
      merged.push(p);
    }
  }
  merged.sort((a, b) => a.start - b.start);
  return relevantProgrammes(merged, now, limit);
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
