import { getRemoteWallpapers } from '../core/remoteGate';

export interface WallpaperEntry {
  url: string;
  caption: string;
  author: string;
  license: string;
}

/**
 * Landscape wallpapers bundled with free-your-tv.
 * All images are CC0 1.0. See CREDITS.md for sources and attribution.
 */
export const WALLPAPERS: readonly WallpaperEntry[] = [
  {
    url: './wallpapers/01-tateyama-kurobe-alpine-route.jpg',
    caption: 'Tateyama Kurobe Alpine Route',
    author: 'lumoplank',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/02-lake-pukaki.jpg',
    caption: 'Lake Pukaki and Aoraki / Mount Cook',
    author: 'Bernard Spragg NZ',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/03-lake-tekapo-lupins.png',
    caption: 'Lupins at Lake Tekapo',
    author: 'Bernard Spragg NZ',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/04-tongariro-alpine-crossing.jpg',
    caption: 'Tongariro Alpine Crossing',
    author: 'Daniel Chen',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/05-aurora-borealis.jpg',
    caption: 'Aurora Borealis over a Lake',
    author: 'Yuliya',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/06-osorezan-lake-usoriyama.jpg',
    caption: 'Lake Usoriyama at Osorezan',
    author: 'lumoplank',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/07-lake-tahoe-autumn-island.jpg',
    caption: 'Autumn Island on Lake Tahoe',
    author: 'Jeff Hopper',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/08-ecola-shoreline-sunset.jpg',
    caption: 'Ecola State Park at Sunset',
    author: 'Ganapathy Kumar',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/09-california-desert-dunes.jpg',
    caption: 'California Desert Dunes',
    author: 'Falkenpost',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/10-deep-winter-fog.jpg',
    caption: 'Deep Winter Fog',
    author: 'Ted Moravec',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/11-cherry-spring-blossoms.jpg',
    caption: 'Cherry Spring Blossoms',
    author: 'Iurie Nistor',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/12-korean-new-year-fireworks.jpg',
    caption: 'Korean New Year Fireworks',
    author: 'stock luong',
    license: 'CC0 1.0'
  },
  {
    url: './wallpapers/13-abstract-music-notes.jpg',
    caption: 'Abstract Music Notes',
    author: 'GrayEnot',
    license: 'CC0 1.0'
  }
];

/** Returns remote wallpapers from site/config.json when available, otherwise bundled defaults. */
export function getActiveWallpapers(): readonly WallpaperEntry[] {
  const remote = getRemoteWallpapers();
  return remote.length > 0 ? remote : WALLPAPERS;
}
