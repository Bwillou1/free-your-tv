import type { LiveChannel } from '../core/iptvApi';
import { isTvPreferences, type TvPreferences } from '../core/preferences';
import { isLiveChannel } from './protocol';

export const TV_STATE_STORAGE_KEY = 'tv_nostr_state';

export interface TvSyncState {
  channels: LiveChannel[];
  pseudonym: string;
  updatedAt: number;
  settings?: TvPreferences;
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
      !parsed.channels.every(isLiveChannel) ||
      typeof parsed.pseudonym !== 'string' ||
      parsed.pseudonym.length > 40 ||
      typeof parsed.updatedAt !== 'number' ||
      !Number.isSafeInteger(parsed.updatedAt) ||
      parsed.updatedAt < 0 ||
      (parsed.settings !== undefined && !isTvPreferences(parsed.settings))
    ) {
      return null;
    }
    return {
      channels: parsed.channels,
      pseudonym: parsed.pseudonym,
      updatedAt: parsed.updatedAt,
      ...(parsed.settings ? { settings: parsed.settings } : {})
    };
  } catch {
    return null;
  }
}

export function saveTvSyncState(state: TvSyncState): void {
  try {
    localStorage.setItem(TV_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep the in-memory state when browser storage is unavailable.
  }
}
