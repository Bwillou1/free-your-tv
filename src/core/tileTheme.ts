/**
 * Harmonious dark-glass palette for uniform 16:9 tiles
 * matching the Apple TV / CleanYourTV aesthetic without harsh white boxes.
 */
const TILE_PALETTE: readonly string[] = [
  'rgba(22, 27, 36, 0.84)',
  'rgba(26, 34, 48, 0.84)',
  'rgba(20, 26, 38, 0.84)',
  'rgba(28, 35, 49, 0.84)',
  'rgba(19, 25, 34, 0.84)'
];

export function getUniformTileColor(seed: string): { bg: string; isLight: boolean } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const bg = TILE_PALETTE[hash % TILE_PALETTE.length];
  return { bg, isLight: false };
}
