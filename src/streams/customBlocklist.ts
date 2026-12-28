/**
 * Local exclusions owned by this project.
 *
 * Keep this file small and reviewable. Public iptv-org entries are fetched at
 * runtime and merged here; no upstream directory snapshot belongs in Git.
 */
export interface LocalBlocklistEntry {
  channel: string;
  reason: string;
  ref: string;
}

/** Add project-specific channel IDs or exact names here when necessary. */
export const CUSTOM_BLOCKLIST: readonly LocalBlocklistEntry[] = [];

/** Normalize directory identifiers consistently for local and remote rules. */
export function normalizeBlocklistChannel(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Merge rules with project-owned local exclusions taking priority over duplicates. */
export function mergeBlocklistEntries(
  remoteEntries: readonly LocalBlocklistEntry[]
): LocalBlocklistEntry[] {
  const merged = new Map<string, LocalBlocklistEntry>();
  for (const entry of [...remoteEntries, ...CUSTOM_BLOCKLIST]) {
    const channel = entry.channel.trim();
    if (!channel) continue;
    const key = normalizeBlocklistChannel(channel);
    if (!key) continue;
    merged.set(key, {
      channel,
      reason: entry.reason || 'custom',
      ref: entry.ref.slice(0, 2_048)
    });
  }
  return [...merged.values()];
}
