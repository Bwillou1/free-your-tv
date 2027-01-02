/**
 * Single destination policy for every stream URL the TV is asked to load:
 * manual custom streams, the IPTV catalogue, remote-supplied channels and
 * every hls.js sub-request (variant playlists, segments, keys).
 *
 * The check is intentionally lexical + literal based: a browser cannot
 * resolve a hostname itself, so private/loopback/link-local/CGNAT/multicast
 * IP literals (IPv4 and IPv6, including IPv4-mapped forms) and obvious local
 * domains are rejected, only `https:` on the standard port is allowed, and
 * URLs carrying embedded credentials are refused. DNS rebinding to a public
 * name that resolves locally cannot be fully prevented from JavaScript; the
 * Private Network Access protections of the platform are the second layer.
 */

export type StreamDestinationIssue =
  | 'invalid-url'
  | 'scheme'
  | 'credentials'
  | 'port'
  | 'private-or-local-host';

export interface StreamDestinationValidation {
  ok: boolean;
  url: URL | null;
  issue: StreamDestinationIssue | null;
  message: string;
}

const MAX_STREAM_URL_LENGTH = 2_048;

const LOCAL_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.localdomain',
  '.internal',
  '.intranet',
  '.home',
  '.lan',
  '.corp',
  '.private'
] as const;

function stripBrackets(hostname: string): string {
  return hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
}

function parseIpv4Dotted(host: string): number[] | null {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return null;
  const parts = match.slice(1).map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return parts;
}

/**
 * Parse non-canonical IPv4 literals (`2130706433`, `0x7f000001`, `0177.0.0.1`).
 * Browsers already normalize these for special schemes, but relays and
 * non-browser callers must not be able to smuggle them past the policy.
 */
function parseIpv4Loose(host: string): number[] | null {
  const dotted = parseIpv4Dotted(host);
  if (dotted) return dotted;
  const labels = host.split('.');
  if (labels.length === 0 || labels.length > 4) return null;
  const values: number[] = [];
  for (const label of labels) {
    if (!/^0x[0-9a-f]+$/i.test(label) && !/^\d+$/.test(label)) return null;
    const value = /^0[xX]/.test(label)
      ? Number.parseInt(label, 16)
      : label.length > 1 && label.startsWith('0')
        ? Number.parseInt(label, 8)
        : Number.parseInt(label, 10);
    if (!Number.isFinite(value) || value < 0) return null;
    values.push(value);
  }
  if (values.length === 1) {
    const value = values[0];
    if (value > 0xffff_ffff) return null;
    return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
  }
  // With fewer than 4 labels the last one encodes the remaining bytes.
  const head = values.slice(0, -1);
  const tail = values[values.length - 1];
  const tailBytes = 4 - head.length;
  if (head.some((part) => part > 255) || tail >= 256 ** tailBytes) return null;
  const bytes = [...head];
  for (let shift = (tailBytes - 1) * 8; shift >= 0; shift -= 8) {
    bytes.push((tail >>> shift) & 0xff);
  }
  return bytes;
}

export function isPrivateOrReservedIpv4(parts: readonly number[]): boolean {
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8 "this host"
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

/** Parse an IPv6 literal (without brackets) into eight 16-bit groups. */
function parseIpv6Groups(host: string): number[] | null {
  let working = host.toLowerCase();
  if (working.includes('%')) return null; // zone identifiers are never public destinations
  if (working.includes('.')) {
    const lastColon = working.lastIndexOf(':');
    if (lastColon < 0) return null;
    const ipv4 = parseIpv4Dotted(working.slice(lastColon + 1));
    if (!ipv4) return null;
    const hi = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const lo = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = working.split('::');
  if (halves.length > 2) return null;
  const parsePart = (part: string): number[] | null => {
    if (part === '') return [];
    const groups: number[] = [];
    for (const label of part.split(':')) {
      if (!/^[0-9a-f]{1,4}$/.test(label)) return null;
      groups.push(Number.parseInt(label, 16));
    }
    return groups;
  };
  if (halves.length === 1) {
    const groups = parsePart(halves[0]);
    return groups && groups.length === 8 ? groups : null;
  }
  const left = parsePart(halves[0]);
  const right = parsePart(halves[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

export function isPrivateOrReservedIpv6(hostname: string): boolean {
  const host = stripBrackets(hostname).toLowerCase();
  const groups = parseIpv6Groups(host);
  if (!groups) return true; // unparsable colon host: fail closed
  const [g0, g1, g2, g3, g4, g5] = groups;
  if (groups.every((group) => group === 0)) return true; // :: unspecified
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return true; // ::1 loopback
  // IPv4-mapped (::ffff:0:0/96), NAT64 well-known (64:ff9b::/96) and
  // IPv4-translated prefixes embed an IPv4 destination: refuse them outright
  // instead of trusting the embedded form to be re-checked by every caller.
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) return true;
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return true;
  if (g0 === 0x2002) {
    // 6to4 embeds the IPv4 relay; only public embeddings would be safe.
    const embedded = [(g1 >> 8) & 0xff, g1 & 0xff, (g2 >> 8) & 0xff, g2 & 0xff];
    if (isPrivateOrReservedIpv4(embedded)) return true;
  }
  if (g0 === 0x2001 && g1 === 0) return true; // Teredo 2001::/32
  if (g0 === 0x2001 && g1 === 0xdb8) return true; // documentation 2001:db8::/32
  if ((g0 & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g0 & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((g0 & 0xffc0) === 0xfec0) return true; // deprecated site-local fec0::/10
  if ((g0 & 0xff00) === 0xff00) return true; // multicast ff00::/8
  if (g0 === 0x100 && g1 === 0 && g2 === 0 && g3 === 0) return true; // discard 100::/64
  return false;
}

/**
 * Classify a hostname (no scheme/port) as a public destination or not.
 * Used for stream URLs and for other outbound destinations such as relays.
 */
export function isPublicDestinationHost(hostnameRaw: string): boolean {
  const host = stripBrackets(hostnameRaw).trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return false;
  if (host.includes(':')) return !isPrivateOrReservedIpv6(host);
  const ipv4 = parseIpv4Loose(host);
  if (/^[0-9a-fx.]+$/i.test(host) && ipv4) return !isPrivateOrReservedIpv4(ipv4);
  if (/^[0-9.]+$/.test(host)) return false; // numeric form that is not a valid IPv4 literal
  if (host === 'localhost') return false;
  if (LOCAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  if (!host.includes('.')) return false; // bare single-label names are LAN/intranet names
  return true;
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  return !isPublicDestinationHost(hostname);
}

/** Validate a stream destination URL against the single shared policy. */
export function validateStreamDestinationUrl(rawUrl: string): StreamDestinationValidation {
  const fail = (issue: StreamDestinationIssue, message: string): StreamDestinationValidation => ({
    ok: false,
    url: null,
    issue,
    message
  });
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > MAX_STREAM_URL_LENGTH) {
    return fail('invalid-url', 'Invalid URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return fail('invalid-url', 'Invalid URL.');
  }
  if (parsed.protocol !== 'https:') {
    return fail('scheme', 'Only HTTPS stream URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    return fail('credentials', 'Stream URLs with embedded credentials are not allowed.');
  }
  if (parsed.port !== '' && parsed.port !== '443') {
    return fail('port', 'Stream URLs on non-standard ports are not allowed.');
  }
  if (!isPublicDestinationHost(parsed.hostname)) {
    return fail('private-or-local-host', 'Private or local network URLs are not allowed.');
  }
  return { ok: true, url: parsed, issue: null, message: '' };
}

/** Convenience used by callers that only need a boolean/zero-arg check. */
export function isAllowedStreamDestinationUrl(rawUrl: string): boolean {
  return validateStreamDestinationUrl(rawUrl).ok;
}

/** Error message for `validateCustomStreamUrl`-style APIs, or null when allowed. */
export function getStreamDestinationError(rawUrl: string): string | null {
  const result = validateStreamDestinationUrl(rawUrl);
  return result.ok ? null : result.message;
}
