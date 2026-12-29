import { normalizeBlocklistChannel } from '../streams/customBlocklist';

export const REMOTE_CONFIG_URL = 'https://bwillou1.github.io/free-your-tv/config.json';
export const REMOTE_BLOCKLIST_URL = 'https://bwillou1.github.io/free-your-tv/blocklist.json';
const DEFAULT_SYNC_INTERVAL_MS = 2 * 60 * 1000;
const MIN_SYNC_INTERVAL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 7_000;
const GATE_OVERLAY_ID = 'fytv-remote-gate-overlay';

export interface RemotePlatforms {
  web: boolean;
  androidTv: boolean;
  roku: boolean;
  webos: boolean;
  tizen: boolean;
}

export interface RemoteAnnouncement {
  enabled: boolean;
  type: 'info' | 'warning';
  dismissible: boolean;
  text: Record<string, string>;
}

export interface RemoteLinks {
  legalUrl: string;
  privacyUrl: string;
  reportFormUrl: string;
  repoUrl: string;
  docsUrl: string;
}

export interface RemoteFeatures {
  remotePairing: boolean;
  remoteSettingsSync: boolean;
  epg: boolean;
  customStreams: boolean;
  screensaver: boolean;
  weather: boolean;
  geolocation: boolean;
  reminders: boolean;
  numericZap: boolean;
  tvGuide: boolean;
  worldRow: boolean;
  radio: boolean;
}

export interface RemoteSecurityPolicy {
  blockDrm: boolean;
  blockTokenAuth: boolean;
  blockLicenseDirectives: boolean;
  blockVodFiles: boolean;
  blockGeoBlocked: boolean;
  blockNot24x7: boolean;
  requireHttpsStreams: boolean;
  hardBlockStatuses: number[];
  manifestTimeoutMs: number;
  blocklistCacheTtlHours: number;
  privateTokenParams: string[];
  drmKeywords: string[];
  blockedCategories: string[];
  blockedCountries: string[];
}

export interface RemoteCatalogPolicy {
  cacheTtlHours: number;
  maxChannelsPerRegion: number;
  healthCheckConcurrency: number;
  healthCheckTimeoutMs: number;
}

export interface RemotePlayerPolicy {
  maxBufferLength: number;
  liveSyncDurationCount: number;
  maxRetries: number;
  disableEme: boolean;
  disableSoftwareAes: boolean;
}

export interface RemoteTimingPolicy {
  wallpaperIntervalMinutes: number;
  screensaverIdleMinutes: number;
  pairingTokenTtlMinutes: number;
  maxCommandAgeSeconds: number;
  epgRefreshHours: number;
}

export interface RemoteThemePolicy {
  background: string;
  surface: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
}

export interface RemoteWallpaperEntry {
  url: string;
  caption: string;
  author: string;
  license: string;
}

export const DEFAULT_REMOTE_PLATFORMS: Readonly<RemotePlatforms> = {
  web: true,
  androidTv: true,
  roku: true,
  webos: true,
  tizen: true
};

export const DEFAULT_REMOTE_FEATURES: Readonly<RemoteFeatures> = {
  remotePairing: true,
  remoteSettingsSync: true,
  epg: true,
  customStreams: true,
  screensaver: true,
  weather: true,
  geolocation: false,
  reminders: true,
  numericZap: true,
  tvGuide: true,
  worldRow: false,
  radio: false
};

export const DEFAULT_SECURITY_POLICY: Readonly<RemoteSecurityPolicy> = {
  blockDrm: true,
  blockTokenAuth: true,
  blockLicenseDirectives: true,
  blockVodFiles: true,
  blockGeoBlocked: false,
  blockNot24x7: false,
  requireHttpsStreams: false,
  hardBlockStatuses: [401, 403, 451],
  manifestTimeoutMs: 7000,
  blocklistCacheTtlHours: 12,
  privateTokenParams: [
    'hdnea',
    'hdnts',
    'edgeauth',
    'k_sig',
    'key-pair-id',
    'policy',
    'signature'
  ],
  drmKeywords: [
    'drm',
    'license',
    'widevine',
    'playready',
    'fairplay',
    'clearkey',
    'streamingkeydelivery'
  ],
  blockedCategories: ['xxx'],
  blockedCountries: []
};

export const DEFAULT_CATALOG_POLICY: Readonly<RemoteCatalogPolicy> = {
  cacheTtlHours: 6,
  maxChannelsPerRegion: 500,
  healthCheckConcurrency: 4,
  healthCheckTimeoutMs: 6000
};

export const DEFAULT_PLAYER_POLICY: Readonly<RemotePlayerPolicy> = {
  maxBufferLength: 30,
  liveSyncDurationCount: 3,
  maxRetries: 3,
  disableEme: true,
  disableSoftwareAes: true
};

export const DEFAULT_TIMING_POLICY: Readonly<RemoteTimingPolicy> = {
  wallpaperIntervalMinutes: 0,
  screensaverIdleMinutes: 10,
  pairingTokenTtlMinutes: 60,
  maxCommandAgeSeconds: 300,
  epgRefreshHours: 6
};

export interface RemoteConfig {
  enabled: boolean;
  version: string;
  minAppVersion: string;
  requireDisclaimerVersion: string;
  syncIntervalMinutes: number;
  message: string;
  apiBase: string;
  radioApiBase: string;
  geoApiUrl: string;
  epgTemplate: string;
  platforms: RemotePlatforms;
  announcement: RemoteAnnouncement;
  links: RemoteLinks;
  relays: string[];
  wallpaperBaseUrl: string;
  wallpapers: RemoteWallpaperEntry[];
  features: RemoteFeatures;
  security: RemoteSecurityPolicy;
  catalog: RemoteCatalogPolicy;
  player: RemotePlayerPolicy;
  timing: RemoteTimingPolicy;
  theme: RemoteThemePolicy | null;
  blocklistUrls: string[];
  defaultCountry: string;
}

export interface RemoteGateState {
  enabled: boolean;
  killSwitch: boolean;
  checked: boolean;
  message: string;
  blockedChannels: number;
  blockedDomains: number;
  lastSyncedAt: number | null;
}

type GateListener = (state: RemoteGateState) => void;

let config: RemoteConfig | null = null;
let rawConfig: Record<string, unknown> | null = null;
let enabled = true;
let killSwitch = false;
let checked = false;
let message = '';
let lastSyncedAt: number | null = null;
let blockedChannels = new Set<string>();
let blockedDomains = new Set<string>();
let timer: ReturnType<typeof setInterval> | null = null;
let syncPromise: Promise<void> | null = null;
let started = false;
let currentIntervalMs = DEFAULT_SYNC_INTERVAL_MS;
const listeners = new Set<GateListener>();

function isLocalDev(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '';
}

function isSecureHttpsUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

function safeHttpsString(value: unknown, fallback: string): string {
  return typeof value === 'string' && isSecureHttpsUrl(value) ? value : fallback;
}

function parseBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function parsePositiveNumber(value: unknown, fallback: number, min = 0, max = 100_000): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : fallback;
}

function parseStringArray(value: unknown, fallback: string[], lowercase = false): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const cleaned = value
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 128)
    .map((v) => (lowercase ? v.trim().toLowerCase() : v.trim()));
  return cleaned;
}

function parseNumberArray(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return [...fallback];
  return value.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 100 && v <= 599);
}

function parseHexColor(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value.trim()) ? value.trim() : '';
}

function parseRemotePlatforms(value: unknown): RemotePlatforms {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    web: parseBool(rec.web, DEFAULT_REMOTE_PLATFORMS.web),
    androidTv: parseBool(rec.androidTv, DEFAULT_REMOTE_PLATFORMS.androidTv),
    roku: parseBool(rec.roku, DEFAULT_REMOTE_PLATFORMS.roku),
    webos: parseBool(rec.webos, DEFAULT_REMOTE_PLATFORMS.webos),
    tizen: parseBool(rec.tizen, DEFAULT_REMOTE_PLATFORMS.tizen)
  };
}

function parseAnnouncement(value: unknown): RemoteAnnouncement {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const textRaw = rec.text && typeof rec.text === 'object' ? (rec.text as Record<string, unknown>) : {};
  const text: Record<string, string> = {};
  for (const [k, v] of Object.entries(textRaw)) {
    if (typeof v === 'string') text[k] = v.slice(0, 400);
  }
  return {
    enabled: parseBool(rec.enabled, false),
    type: rec.type === 'warning' ? 'warning' : 'info',
    dismissible: parseBool(rec.dismissible, true),
    text
  };
}

function parseLinks(value: unknown): RemoteLinks {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    legalUrl: safeHttpsString(rec.legalUrl, ''),
    privacyUrl: safeHttpsString(rec.privacyUrl, ''),
    reportFormUrl: safeHttpsString(rec.reportFormUrl, ''),
    repoUrl: safeHttpsString(rec.repoUrl, ''),
    docsUrl: safeHttpsString(rec.docsUrl, '')
  };
}

function parseWssRelays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => {
    if (typeof v !== 'string') return false;
    try {
      return new URL(v).protocol === 'wss:';
    } catch {
      return false;
    }
  });
}

function parseRemoteFeatures(value: unknown): RemoteFeatures {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    remotePairing: parseBool(rec.remotePairing, DEFAULT_REMOTE_FEATURES.remotePairing),
    remoteSettingsSync: parseBool(rec.remoteSettingsSync, DEFAULT_REMOTE_FEATURES.remoteSettingsSync),
    epg: parseBool(rec.epg, DEFAULT_REMOTE_FEATURES.epg),
    customStreams: parseBool(rec.customStreams, DEFAULT_REMOTE_FEATURES.customStreams),
    screensaver: parseBool(rec.screensaver, DEFAULT_REMOTE_FEATURES.screensaver),
    weather: parseBool(rec.weather, DEFAULT_REMOTE_FEATURES.weather),
    geolocation: parseBool(rec.geolocation, DEFAULT_REMOTE_FEATURES.geolocation),
    reminders: parseBool(rec.reminders, DEFAULT_REMOTE_FEATURES.reminders),
    numericZap: parseBool(rec.numericZap, DEFAULT_REMOTE_FEATURES.numericZap),
    tvGuide: parseBool(rec.tvGuide, DEFAULT_REMOTE_FEATURES.tvGuide),
    worldRow: parseBool(rec.worldRow, DEFAULT_REMOTE_FEATURES.worldRow),
    radio: parseBool(rec.radio, DEFAULT_REMOTE_FEATURES.radio)
  };
}

function parseSecurityPolicy(value: unknown): RemoteSecurityPolicy {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    blockDrm: parseBool(rec.blockDrm, DEFAULT_SECURITY_POLICY.blockDrm),
    blockTokenAuth: parseBool(rec.blockTokenAuth, DEFAULT_SECURITY_POLICY.blockTokenAuth),
    blockLicenseDirectives: parseBool(
      rec.blockLicenseDirectives,
      DEFAULT_SECURITY_POLICY.blockLicenseDirectives
    ),
    blockVodFiles: parseBool(rec.blockVodFiles, DEFAULT_SECURITY_POLICY.blockVodFiles),
    blockGeoBlocked: parseBool(rec.blockGeoBlocked, DEFAULT_SECURITY_POLICY.blockGeoBlocked),
    blockNot24x7: parseBool(rec.blockNot24x7, DEFAULT_SECURITY_POLICY.blockNot24x7),
    requireHttpsStreams: parseBool(
      rec.requireHttpsStreams,
      DEFAULT_SECURITY_POLICY.requireHttpsStreams
    ),
    hardBlockStatuses: parseNumberArray(
      rec.hardBlockStatuses,
      DEFAULT_SECURITY_POLICY.hardBlockStatuses
    ),
    manifestTimeoutMs: parsePositiveNumber(
      rec.manifestTimeoutMs,
      DEFAULT_SECURITY_POLICY.manifestTimeoutMs,
      1000,
      30_000
    ),
    blocklistCacheTtlHours: parsePositiveNumber(
      rec.blocklistCacheTtlHours,
      DEFAULT_SECURITY_POLICY.blocklistCacheTtlHours,
      0,
      168
    ),
    privateTokenParams: parseStringArray(
      rec.privateTokenParams,
      DEFAULT_SECURITY_POLICY.privateTokenParams,
      true
    ),
    drmKeywords: parseStringArray(rec.drmKeywords, DEFAULT_SECURITY_POLICY.drmKeywords, true),
    blockedCategories: parseStringArray(
      rec.blockedCategories,
      DEFAULT_SECURITY_POLICY.blockedCategories,
      true
    ),
    blockedCountries: parseStringArray(
      rec.blockedCountries,
      DEFAULT_SECURITY_POLICY.blockedCountries,
      true
    )
  };
}

function parseCatalogPolicy(value: unknown): RemoteCatalogPolicy {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    cacheTtlHours: parsePositiveNumber(rec.cacheTtlHours, DEFAULT_CATALOG_POLICY.cacheTtlHours, 0, 72),
    maxChannelsPerRegion: parsePositiveNumber(
      rec.maxChannelsPerRegion,
      DEFAULT_CATALOG_POLICY.maxChannelsPerRegion,
      0,
      5000
    ),
    healthCheckConcurrency: parsePositiveNumber(
      rec.healthCheckConcurrency,
      DEFAULT_CATALOG_POLICY.healthCheckConcurrency,
      1,
      16
    ),
    healthCheckTimeoutMs: parsePositiveNumber(
      rec.healthCheckTimeoutMs,
      DEFAULT_CATALOG_POLICY.healthCheckTimeoutMs,
      1000,
      30_000
    )
  };
}

function parsePlayerPolicy(value: unknown): RemotePlayerPolicy {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    maxBufferLength: parsePositiveNumber(rec.maxBufferLength, DEFAULT_PLAYER_POLICY.maxBufferLength, 5, 120),
    liveSyncDurationCount: parsePositiveNumber(
      rec.liveSyncDurationCount,
      DEFAULT_PLAYER_POLICY.liveSyncDurationCount,
      1,
      10
    ),
    maxRetries: parsePositiveNumber(rec.maxRetries, DEFAULT_PLAYER_POLICY.maxRetries, 0, 10),
    disableEme: parseBool(rec.disableEme, DEFAULT_PLAYER_POLICY.disableEme),
    disableSoftwareAes: parseBool(rec.disableSoftwareAes, DEFAULT_PLAYER_POLICY.disableSoftwareAes)
  };
}

function parseTimingPolicy(value: unknown): RemoteTimingPolicy {
  const rec = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    wallpaperIntervalMinutes: parsePositiveNumber(
      rec.wallpaperIntervalMinutes,
      DEFAULT_TIMING_POLICY.wallpaperIntervalMinutes,
      0,
      1440
    ),
    screensaverIdleMinutes: parsePositiveNumber(
      rec.screensaverIdleMinutes,
      DEFAULT_TIMING_POLICY.screensaverIdleMinutes,
      0,
      240
    ),
    pairingTokenTtlMinutes: parsePositiveNumber(
      rec.pairingTokenTtlMinutes,
      DEFAULT_TIMING_POLICY.pairingTokenTtlMinutes,
      1,
      1440
    ),
    maxCommandAgeSeconds: parsePositiveNumber(
      rec.maxCommandAgeSeconds,
      DEFAULT_TIMING_POLICY.maxCommandAgeSeconds,
      30,
      3600
    ),
    epgRefreshHours: parsePositiveNumber(
      rec.epgRefreshHours,
      DEFAULT_TIMING_POLICY.epgRefreshHours,
      1,
      72
    )
  };
}

function parseThemePolicy(value: unknown): RemoteThemePolicy | null {
  if (!value || typeof value !== 'object') return null;
  const rec = value as Record<string, unknown>;
  const background = parseHexColor(rec.background);
  const surface = parseHexColor(rec.surface);
  const accent = parseHexColor(rec.accent);
  const textPrimary = parseHexColor(rec.textPrimary);
  const textMuted = parseHexColor(rec.textMuted);
  if (!background && !surface && !accent && !textPrimary && !textMuted) return null;
  return { background, surface, accent, textPrimary, textMuted };
}

function parseRemoteWallpapers(value: unknown): RemoteWallpaperEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: RemoteWallpaperEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.url !== 'string' || !isSecureHttpsUrl(rec.url)) continue;
    entries.push({
      url: rec.url,
      caption: typeof rec.caption === 'string' ? rec.caption.slice(0, 120) : '',
      author: typeof rec.author === 'string' ? rec.author.slice(0, 120) : '',
      license: typeof rec.license === 'string' ? rec.license.slice(0, 64) : ''
    });
  }
  return entries;
}

function parseRemoteBlocklist(value: unknown): {
  channels: Set<string>;
  domains: Set<string>;
  kill: boolean;
  killMessage: string;
} {
  const channels = new Set<string>();
  const domains = new Set<string>();
  let kill = false;
  let killMessage = '';

  if (!Array.isArray(value)) {
    return { channels, domains, kill, killMessage };
  }

  for (const item of value) {
    if (typeof item === 'string') {
      const normalized = normalizeBlocklistChannel(item);
      if (normalized) channels.add(normalized);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (record.killSwitch === true) {
      kill = true;
      if (typeof record.reason === 'string' && record.reason.trim()) {
        killMessage = record.reason.trim();
      }
      continue;
    }
    if (typeof record.channel === 'string') {
      const normalized = normalizeBlocklistChannel(record.channel);
      if (normalized) channels.add(normalized);
    }
    if (typeof record.domain === 'string') {
      const host = record.domain.trim().toLowerCase().replace(/^\.+/, '');
      if (host) domains.add(host);
    }
  }

  return { channels, domains, kill, killMessage };
}

function getSnapshot(): RemoteGateState {
  return {
    enabled: enabled && !killSwitch,
    killSwitch,
    checked,
    message,
    blockedChannels: blockedChannels.size,
    blockedDomains: blockedDomains.size,
    lastSyncedAt
  };
}

function updateGateOverlay(): void {
  if (typeof document === 'undefined') return;
  const active = enabled && !killSwitch;
  const existing = document.getElementById(GATE_OVERLAY_ID);
  if (active) {
    existing?.remove();
    return;
  }

  // Stop any playing video or audio immediately on fail-closed shutoff.
  document.querySelectorAll('video, audio').forEach((media) => {
    try {
      const el = media as HTMLMediaElement;
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore media teardown errors.
    }
  });

  const overlay = existing ?? document.createElement('div');
  overlay.id = GATE_OVERLAY_ID;
  overlay.setAttribute('role', 'alert');
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'background:#09090b',
    'color:#f4f4f5',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'padding:32px',
    'text-align:center',
    'font-family:-apple-system,BlinkMacSystemFont,"Inter",sans-serif'
  ].join(';');

  const title = document.createElement('h1');
  title.textContent = 'Service unavailable';
  title.style.cssText = 'margin:0 0 12px;font-size:28px;font-weight:600;letter-spacing:-0.02em;';

  const body = document.createElement('p');
  body.textContent = message || 'Access to remote directories and streams is currently disabled.';
  body.style.cssText = 'margin:0;max-width:520px;font-size:15px;line-height:1.5;color:#8e8e93;';

  overlay.replaceChildren(title, body);
  if (!existing && document.body) {
    document.body.appendChild(overlay);
  }
}

function applyRemoteTheme(theme: RemoteThemePolicy | null): void {
  if (typeof document === 'undefined' || !theme) return;
  const root = document.documentElement.style;
  if (theme.background) root.setProperty('--bg-color', theme.background);
  if (theme.surface) root.setProperty('--surface-color', theme.surface);
  if (theme.accent) root.setProperty('--accent-color', theme.accent);
  if (theme.textPrimary) root.setProperty('--text-primary', theme.textPrimary);
  if (theme.textMuted) root.setProperty('--text-muted', theme.textMuted);
}

function notify(): void {
  applyRemoteTheme(config?.theme ?? null);
  updateGateOverlay();
  const snapshot = getSnapshot();
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Keep gate notifications isolated from listener errors.
    }
  }
}

async function fetchNoStore(url: string): Promise<Response> {
  if (!isSecureHttpsUrl(url)) {
    throw new Error('Refusing non-HTTPS remote gate URL');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      mode: 'cors',
      cache: 'no-store'
    });
  } finally {
    clearTimeout(timeout);
  }
}

function scheduleInterval(ms: number): void {
  const clamped = Math.max(MIN_SYNC_INTERVAL_MS, ms);
  if (timer && clamped === currentIntervalMs) return;
  if (timer) clearInterval(timer);
  currentIntervalMs = clamped;
  timer = setInterval(() => {
    void syncRemoteGate();
  }, currentIntervalMs);
}

const onWake = (): void => {
  void syncRemoteGate();
};

export function startRemoteGate(): void {
  if (started) return;
  started = true;
  void syncRemoteGate();
  scheduleInterval(currentIntervalMs);
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onWake);
    window.addEventListener('online', onWake);
  }
}

export function stopRemoteGate(): void {
  started = false;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('focus', onWake);
    window.removeEventListener('online', onWake);
  }
}

export function syncRemoteGate(): Promise<void> {
  if (syncPromise) return syncPromise;
  syncPromise = (async () => {
    const dev = isLocalDev();
    let nextEnabled = true;
    let nextKill = false;
    let nextMessage = '';
    let nextChannels = new Set<string>();
    let nextDomains = new Set<string>();
    let blocklistUrl = REMOTE_BLOCKLIST_URL;

    try {
      const configRes = await fetchNoStore(REMOTE_CONFIG_URL);
      if (configRes.status === 404 || configRes.status === 410) {
        // Fail closed if the central config file was deleted.
        nextEnabled = false;
        nextKill = true;
        nextMessage = 'Remote configuration removed.';
      } else if (configRes.ok) {
        const parsed = (await configRes.json()) as Partial<RemoteConfig>;
        if (!parsed || typeof parsed !== 'object' || parsed.enabled === false) {
          nextEnabled = false;
          nextKill = true;
          nextMessage = typeof parsed?.message === 'string' ? parsed.message : 'Service disabled.';
        } else {
          rawConfig = parsed as Record<string, unknown>;
          config = {
            enabled: true,
            version: typeof parsed.version === 'string' ? parsed.version : '0.1.0',
            minAppVersion: typeof parsed.minAppVersion === 'string' ? parsed.minAppVersion : '0.0.0',
            requireDisclaimerVersion:
              typeof parsed.requireDisclaimerVersion === 'string' ? parsed.requireDisclaimerVersion : '',
            syncIntervalMinutes:
              typeof parsed.syncIntervalMinutes === 'number' && parsed.syncIntervalMinutes > 0
                ? parsed.syncIntervalMinutes
                : 2,
            message: typeof parsed.message === 'string' ? parsed.message : '',
            apiBase: safeHttpsString(parsed.apiBase, 'https://iptv-org.github.io/api'),
            radioApiBase: safeHttpsString(parsed.radioApiBase, 'https://de1.api.radio-browser.info'),
            geoApiUrl: safeHttpsString(parsed.geoApiUrl, 'https://ipwho.is/'),
            epgTemplate: safeHttpsString(parsed.epgTemplate, ''),
            platforms: parseRemotePlatforms(parsed.platforms),
            announcement: parseAnnouncement(parsed.announcement),
            links: parseLinks(parsed.links),
            relays: parseWssRelays(parsed.relays),
            wallpaperBaseUrl: safeHttpsString(parsed.wallpaperBaseUrl, ''),
            wallpapers: parseRemoteWallpapers(parsed.wallpapers),
            features: parseRemoteFeatures(parsed.features),
            security: parseSecurityPolicy(parsed.security),
            catalog: parseCatalogPolicy(parsed.catalog),
            player: parsePlayerPolicy(parsed.player),
            timing: parseTimingPolicy(parsed.timing),
            theme: parseThemePolicy(parsed.theme),
            blocklistUrls: Array.isArray(parsed.blocklistUrls)
              ? parsed.blocklistUrls.filter((u): u is string => typeof u === 'string' && isSecureHttpsUrl(u))
              : [REMOTE_BLOCKLIST_URL],
            defaultCountry: typeof parsed.defaultCountry === 'string' ? parsed.defaultCountry : 'US'
          };
          scheduleInterval(config.syncIntervalMinutes * 60 * 1000);
          const customUrl = config.blocklistUrls.find((u) => u.includes('free-your-tv'));
          if (customUrl) blocklistUrl = customUrl;
        }
      } else if (!dev) {
        // Fail closed on unexpected non-OK responses outside local dev.
        nextEnabled = false;
        nextKill = true;
      }
    } catch {
      // Allow local dev offline, but fail closed only when explicitly deleted/disabled.
      if (dev) {
        checked = true;
        return;
      }
      return;
    }

    if (nextEnabled) {
      try {
        const blockRes = await fetchNoStore(blocklistUrl);
        if (blockRes.status === 404 || blockRes.status === 410) {
          nextEnabled = false;
          nextKill = true;
          nextMessage = 'Remote blocklist removed.';
        } else if (blockRes.ok) {
          const parsedBlocklist = parseRemoteBlocklist(await blockRes.json());
          nextChannels = parsedBlocklist.channels;
          nextDomains = parsedBlocklist.domains;
          if (parsedBlocklist.kill) {
            nextEnabled = false;
            nextKill = true;
            nextMessage = parsedBlocklist.killMessage || 'Access suspended.';
          }
        }
      } catch {
        // Keep previous blocklist snapshot on transient network errors.
      }
    }

    enabled = nextEnabled;
    killSwitch = nextKill;
    message = nextMessage;
    blockedChannels = nextChannels;
    blockedDomains = nextDomains;
    checked = true;
    lastSyncedAt = Date.now();
    notify();
  })().finally(() => {
    syncPromise = null;
  });
  return syncPromise;
}

export function isGateEnabled(): boolean {
  return enabled && !killSwitch;
}

export function getRemoteConfig(): RemoteConfig | null {
  return config;
}

/**
 * Forward-compatible reader for future dot-separated keys added to site/config.json
 * without requiring older TV builds to know the key ahead of time.
 */
export function getRemoteValue<T>(path: string, fallback: T): T {
  if (!rawConfig || !path) return fallback;
  let current: unknown = rawConfig;
  for (const segment of path.split('.')) {
    if (!current || typeof current !== 'object' || !(segment in current)) return fallback;
    current = (current as Record<string, unknown>)[segment];
  }
  return (current as T) ?? fallback;
}

export function isFeatureEnabled(feature: keyof RemoteFeatures): boolean {
  if (!isGateEnabled()) return false;
  if (!config) return DEFAULT_REMOTE_FEATURES[feature];
  return config.features[feature];
}

export function getSecurityPolicy(): Readonly<RemoteSecurityPolicy> {
  if (!config) return DEFAULT_SECURITY_POLICY;
  return config.security;
}

export function getRemoteWallpapers(): readonly RemoteWallpaperEntry[] {
  if (!config || config.wallpapers.length === 0) return [];
  return config.wallpapers;
}

export function isPlatformEnabled(platform: keyof RemotePlatforms): boolean {
  if (!isGateEnabled()) return false;
  if (!config) return DEFAULT_REMOTE_PLATFORMS[platform];
  return config.platforms[platform];
}

export function getRemoteRelays(): readonly string[] {
  return config?.relays ?? [];
}

export function getCatalogPolicy(): Readonly<RemoteCatalogPolicy> {
  return config?.catalog ?? DEFAULT_CATALOG_POLICY;
}

export function getPlayerPolicy(): Readonly<RemotePlayerPolicy> {
  return config?.player ?? DEFAULT_PLAYER_POLICY;
}

export function getTimingPolicy(): Readonly<RemoteTimingPolicy> {
  return config?.timing ?? DEFAULT_TIMING_POLICY;
}

export function getRemoteAnnouncement(): RemoteAnnouncement | null {
  return config?.announcement ?? null;
}

export function getRemoteLinks(): RemoteLinks | null {
  return config?.links ?? null;
}

export function isChannelBlockedByGate(values: Array<string | undefined>): boolean {
  if (!enabled || killSwitch) return true;
  if (blockedChannels.size === 0) return false;
  return values.some((value) => {
    if (!value) return false;
    const normalized = normalizeBlocklistChannel(value);
    return normalized ? blockedChannels.has(normalized) : false;
  });
}

export function isUrlBlockedByGate(url: string): boolean {
  if (!enabled || killSwitch) return true;
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return true;
  if (blockedDomains.size === 0) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return true;
  for (const domain of blockedDomains) {
    if (host === domain || host.endsWith(`.${domain}`)) return true;
  }
  return false;
}

export function subscribeRemoteGate(listener: GateListener): () => void {
  listeners.add(listener);
  listener(getSnapshot());
  return () => listeners.delete(listener);
}
