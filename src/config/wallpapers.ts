export interface WallpaperEntry {
  url: string;
  caption: string;
  author: string;
  license: string;
}

/**
 * Original 16:9 wallpapers bundled with free-your-tv (MIT-compatible).
 * Zero Unsplash or third-party restricted photos are included.
 */
export const WALLPAPERS: readonly WallpaperEntry[] = [
  {
    url: './wallpapers/01-mountain-lake.jpg',
    caption: 'Alpine Mountain Lake',
    author: 'free-your-tv (original generated artwork)',
    license: 'MIT'
  },
  {
    url: './wallpapers/02-northern-lights.jpg',
    caption: 'Northern Lights Over Arctic Lake',
    author: 'free-your-tv (original generated artwork)',
    license: 'MIT'
  },
  {
    url: './wallpapers/03-autumn-forest-lake.jpg',
    caption: 'Autumn Forest Lake',
    author: 'free-your-tv (original generated artwork)',
    license: 'MIT'
  },
  {
    url: './wallpapers/04-coastal-cliffs.jpg',
    caption: 'Emerald Coastal Cliffs',
    author: 'free-your-tv (original generated artwork)',
    license: 'MIT'
  },
  {
    url: './wallpapers/05-earth-orbit-horizon.jpg',
    caption: 'Earth Horizon from Orbit',
    author: 'free-your-tv (original generated artwork)',
    license: 'MIT'
  }
];
