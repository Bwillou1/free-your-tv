const HEALTH_KEY = 'fytv_stream_health_v1';
const COOLDOWN_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 500;

export interface StreamHealthEntry {
  okCount: number;
  failCount: number;
  lastLatencyMs: number | null;
  lastErrorStatus: number | null;
  cooldownUntil: number;
  updatedAt: number;
}

type HealthMap = Record<string, StreamHealthEntry>;

function readMap(): HealthMap {
  try {
    const raw = localStorage.getItem(HEALTH_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as HealthMap) : {};
  } catch {
    return {};
  }
}

function writeMap(map: HealthMap): void {
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.updatedAt ?? 0) - (map[b]?.updatedAt ?? 0))
        .slice(0, keys.length - MAX_ENTRIES)
        .forEach((key) => delete map[key]);
    }
    localStorage.setItem(HEALTH_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors on constrained TVs.
  }
}

export function recordStreamSuccess(channelId: string, latencyMs: number): void {
  if (!channelId) return;
  const map = readMap();
  const prev = map[channelId];
  map[channelId] = {
    okCount: (prev?.okCount ?? 0) + 1,
    failCount: prev?.failCount ?? 0,
    lastLatencyMs: Math.max(0, Math.round(latencyMs)),
    lastErrorStatus: null,
    cooldownUntil: 0,
    updatedAt: Date.now()
  };
  writeMap(map);
}

export function recordStreamFailure(channelId: string, statusCode: number | null = null): void {
  if (!channelId) return;
  const map = readMap();
  const prev = map[channelId];
  const failCount = (prev?.failCount ?? 0) + 1;
  const hardBlock = statusCode === 401 || statusCode === 403 || statusCode === 451;
  const now = Date.now();
  map[channelId] = {
    okCount: prev?.okCount ?? 0,
    failCount,
    lastLatencyMs: prev?.lastLatencyMs ?? null,
    lastErrorStatus: statusCode,
    cooldownUntil: hardBlock || failCount >= 2 ? now + COOLDOWN_MS : 0,
    updatedAt: now
  };
  writeMap(map);
}

export function isChannelInCooldown(channelId: string): boolean {
  if (!channelId) return false;
  const entry = readMap()[channelId];
  return Boolean(entry && entry.cooldownUntil > Date.now());
}

/** Higher score means more reliable and faster to start locally. */
export function getChannelReliabilityScore(channelId: string): number {
  const entry = readMap()[channelId];
  if (!entry) return 0;
  if (entry.cooldownUntil > Date.now()) return -1000;
  const base = entry.okCount * 10 - entry.failCount * 15;
  const speedBonus = entry.lastLatencyMs !== null ? Math.max(0, 5 - Math.floor(entry.lastLatencyMs / 1000)) : 0;
  return base + speedBonus;
}
