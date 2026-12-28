/**
 * Deterministic brand-like background palette for uniform 16:9 tiles
 * when an app or IPTV channel does not provide a full 16:9 banner.
 */
const TILE_PALETTE: readonly string[] = [
  '#14161B',
  '#1E293B',
  '#FFFFFF',
  '#0F172A',
  '#1F2937',
  '#18181B'
];

export function getUniformTileColor(seed: string): { bg: string; isLight: boolean } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const bg = TILE_PALETTE[hash % TILE_PALETTE.length];
  return { bg, isLight: bg === '#FFFFFF' };
}
