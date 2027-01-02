import { isTvPreferences, type TvPreferences } from '../core/preferences';
import { isLiveChannel, isPlausibleSyncRevision } from './protocol';

export const TV_STATE_STORAGE_KEY = 'tv_nostr_state';

/**
 * Minimal persisted channel identity. Full channel data (stream URL, logo,
 * quality) is resolved lazily from the catalog instead of duplicating up to
 * 100 complete objects in localStorage.
 */
export interface StoredChannelMeta {
  id: string;
  name: string;
  category?: string;
}

export interface TvSyncState {
  channels: StoredChannelMeta[];
  pseudonym: string;
  updatedAt: number;
  settings?: TvPreferences;
}

function isStoredChannelMeta(value: unknown): value is StoredChannelMeta {
  if (!value || typeof value !== 'object') return false;
  const channel = value as Record<string, unknown>;
  return (
    typeof channel.id === 'string' &&
    channel.id.length > 0 &&
    channel.id.length <= 128 &&
    typeof channel.name === 'string' &&
    channel.name.length > 0 &&
    channel.name.length <= 200 &&
    (channel.category === undefined ||
      (typeof channel.category === 'string' && channel.category.length <= 64))
  );
}

export function toStoredChannelMeta(channel: StoredChannelMeta): StoredChannelMeta {
  return {
    id: channel.id,
    name: channel.name,
    ...(channel.category ? { category: channel.category } : {})
  };
}

export function emptyTvSyncState(): TvSyncState {
  return { channels: [], pseudonym: '', updatedAt: 0 };
}

export function loadTvSyncState(): TvSyncState | null {
  try {
    const raw = localStorage.getItem(TV_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TvSyncState>;
    if (
      !Array.isArray(parsed.channels) ||
      parsed.channels.length > 100 ||
      !parsed.channels.every(isStoredChannelMeta) ||
      typeof parsed.pseudonym !== 'string' ||
      parsed.pseudonym.length > 40 ||
      !isPlausibleSyncRevision(parsed.updatedAt) ||
      (parsed.settings !== undefined && !isTvPreferences(parsed.settings))
    ) {
      return null;
    }
    const hasLegacyFullChannels = parsed.channels.some((channel) => isLiveChannel(channel));
    const state: TvSyncState = {
      // Valid legacy objects remain available in memory for supplemental/custom
      // channels; the write below migrates the persisted key to minimal metadata.
      channels: parsed.channels.map((channel) =>
        isLiveChannel(channel) ? channel : toStoredChannelMeta(channel)
      ),
      pseudonym: parsed.pseudonym,
      updatedAt: parsed.updatedAt,
      ...(parsed.settings ? { settings: parsed.settings } : {})
    };
    if (hasLegacyFullChannels) saveTvSyncState(state);
    return state;
  } catch {
    return null;
  }
}

export function saveTvSyncState(state: TvSyncState): void {
  try {
    // Defense in depth: even a legacy caller passing full LiveChannel objects
    // cannot write stream URLs, logos, or other large fields to this key.
    const channels = state.channels
      .slice(0, 100)
      .filter(isStoredChannelMeta)
      .map(toStoredChannelMeta);
    localStorage.setItem(
      TV_STATE_STORAGE_KEY,
      JSON.stringify({ ...state, channels })
    );
  } catch {
    // Keep the in-memory state when browser storage is unavailable.
  }
}
