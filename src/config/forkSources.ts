/**
 * Empty extension point for self-hosted forks and local builds.
 *
 * This repository ships with ZERO hardcoded video stream URLs.
 * Maintainers of self-hosted forks or local builds may declare their own
 * authorized HLS streams here (for example local, community, or internal feeds).
 *
 * Rules:
 * - Fork maintainers are solely responsible for any sources they add.
 * - Every entry still passes through Stream Shield (getStreamRejection) and
 *   validateCustomStreamUrl (HTTPS only, no private/local hosts, no Xtream/credentials,
 *   no blocklisted domains or DRM).
 */
export interface ForkSourceEntry {
  id?: string;
  name: string;
  url: string;
  country?: string;
  languages?: string[];
  categories?: string[];
  logo?: string;
}

export const FORK_SOURCES: readonly ForkSourceEntry[] = [];
