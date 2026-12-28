/**
 * Approximate, client-side IP region detection.
 *
 * The response is never persisted. A VPN/proxy/datacenter indicator or an
 * inconsistent browser timezone makes the IP result unusable; the user's
 * explicit language and region remain authoritative in that case.
 */

export const GEOLOCATION_ENDPOINT = 'https://ipwho.is/';

export interface IpLocation {
  country: string;
  subdivision?: string;
  city?: string;
  timezone?: string;
  vpnDetected: boolean;
  timezoneCoherent: boolean;
}

export interface SmartRegion {
  region: string;
  locale: string;
  source: 'user' | 'ip';
  vpnDetected: boolean;
  location?: IpLocation;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function booleanIndicator(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  if (['true', 'yes', '1'].includes(normalized)) return true;
  return /^(vpn|proxy|hosting|hosted|datacenter|data center|commercial|business)$/i.test(normalized);
}

/** Explicit hosting/proxy signals are preferred over unreliable IP reputation lists. */
export function isLikelyVpn(payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  const connection = isRecord(payload.connection) ? payload.connection : null;
  const values = [
    payload.vpn,
    payload.proxy,
    payload.is_vpn,
    payload.is_proxy,
    payload.hosting,
    payload.datacenter,
    payload.is_datacenter,
    connection?.vpn,
    connection?.proxy,
    connection?.is_vpn,
    connection?.is_proxy,
    connection?.hosting,
    connection?.datacenter,
    connection?.type,
    connection?.connection_type
  ];
  if (values.some(booleanIndicator)) return true;
  const organization = [payload.org, payload.isp, payload.organization, connection?.org, connection?.isp]
    .map(text)
    .filter((value): value is string => Boolean(value))
    .join(' ');
  return /\b(amazon web services|aws|google cloud|microsoft azure|digitalocean|digital ocean|ovh|hetzner|linode|datacenter|data center|hosting provider|server farm)\b/i.test(organization);
}

export function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Small timezone hints for the regions supported by the TV, not an IP database. */
const TIMEZONE_COUNTRIES: Record<string, readonly string[]> = {
  'America/Toronto': ['CA'],
  'America/Vancouver': ['CA'],
  'America/Winnipeg': ['CA'],
  'America/Halifax': ['CA'],
  'America/New_York': ['US', 'CA'],
  'America/Chicago': ['US', 'CA', 'MX'],
  'America/Denver': ['US', 'CA', 'MX'],
  'America/Los_Angeles': ['US', 'CA', 'MX'],
  'America/Phoenix': ['US'],
  'America/Anchorage': ['US'],
  'America/Mexico_City': ['MX'],
  'Europe/Paris': ['FR', 'BE', 'CH'],
  'Europe/Brussels': ['BE', 'FR'],
  'Europe/Zurich': ['CH'],
  'Europe/London': ['GB'],
  'Europe/Berlin': ['DE', 'AT', 'CH'],
  'Europe/Madrid': ['ES']
};

function timezoneMatchesCountry(timezone: string, country: string): boolean {
  return TIMEZONE_COUNTRIES[timezone]?.includes(country) ?? false;
}

function utcOffset(timezone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      timeZoneName: 'longOffset'
    }).formatToParts(new Date());
    const value = parts.find((part) => part.type === 'timeZoneName')?.value;
    const match = value?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
    if (!match) return null;
    const sign = match[1] === '-' ? -1 : 1;
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  } catch {
    return null;
  }
}

export function assessIpLocation(
  payload: unknown,
  timezone = browserTimezone(),
  preferredRegion = ''
): IpLocation | null {
  if (!isRecord(payload) || payload.success === false) return null;
  const country = text(payload.country_code ?? payload.countryCode ?? payload.country)?.toUpperCase();
  if (!country || !/^[A-Z]{2}$/.test(country)) return null;
  const timezoneValue = text(
    isRecord(payload.timezone) ? payload.timezone.name : payload.timezone
  );
  const vpnDetected = isLikelyVpn(payload);
  let timezoneCoherent = false;
  if (!vpnDetected) {
    if (!timezone || !timezoneValue) {
      timezoneCoherent = country === preferredRegion;
    } else if (timezone === timezoneValue) {
      timezoneCoherent = true;
    } else if (timezoneMatchesCountry(timezone, country)) {
      timezoneCoherent = true;
    } else {
      const ipOffset = utcOffset(timezoneValue);
      const browserOffset = utcOffset(timezone);
      timezoneCoherent =
        ipOffset !== null && browserOffset !== null && Math.abs(ipOffset - browserOffset) <= 60;
    }
  }
  return {
    country,
    subdivision: text(payload.region ?? payload.region_name ?? payload.province ?? payload.state),
    city: text(payload.city),
    timezone: timezoneValue,
    vpnDetected,
    timezoneCoherent
  };
}

/**
 * Resolve a region without storing the IP response. The locale always stays
 * the user's choice; only a coherent IP country can override the catalog region.
 */
export async function detectSmartRegion(
  preferredRegion: string,
  preferredLocale: string,
  fetcher: typeof fetch = fetch
): Promise<SmartRegion> {
  const fallback: SmartRegion = {
    region: preferredRegion,
    locale: preferredLocale,
    source: 'user',
    vpnDetected: false
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4_500);
  try {
    const response = await fetcher(GEOLOCATION_ENDPOINT, {
      signal: controller.signal,
      cache: 'no-store',
      mode: 'cors'
    });
    if (!response.ok) return fallback;
    const location = assessIpLocation(await response.json(), browserTimezone(), preferredRegion);
    if (!location) return fallback;
    if (location.vpnDetected || !location.timezoneCoherent) {
      return { ...fallback, vpnDetected: location.vpnDetected };
    }
    return {
      region: location.country,
      locale: preferredLocale,
      source: 'ip',
      vpnDetected: false,
      location
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeout);
  }
}
