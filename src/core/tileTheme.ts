/**
 * Neutral OLED charcoal palette for uniform 16:9 broadcast tiles.
 * Avoids tinted navy/indigo surfaces for a quiet hardware-native aesthetic.
 */
const TILE_PALETTE: readonly string[] = [
  '#111113',
  '#141416',
  '#161618',
  '#121214',
  '#151517'
];

export function getUniformTileColor(seed: string): { bg: string; isLight: boolean } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const bg = TILE_PALETTE[hash % TILE_PALETTE.length];
  return { bg, isLight: false };
}
