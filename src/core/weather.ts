export interface WeatherSnapshot {
  temperatureC: number;
  weatherCode: number;
  fetchedAt: number;
}

const DEFAULT_COORDS: Record<string, { lat: number; lon: number }> = {
  CA: { lat: 45.5017, lon: -73.5673 },
  US: { lat: 40.7128, lon: -74.006 },
  MX: { lat: 19.4326, lon: -99.1332 },
  FR: { lat: 48.8566, lon: 2.3522 },
  BE: { lat: 50.8503, lon: 4.3517 },
  CH: { lat: 46.948, lon: 7.4474 },
  GB: { lat: 51.5074, lon: -0.1278 },
  DE: { lat: 52.52, lon: 13.405 },
  AT: { lat: 48.2082, lon: 16.3738 },
  ES: { lat: 40.4168, lon: -3.7038 }
};

const CACHE_TTL_MS = 30 * 60 * 1000;
const memoryCache = new Map<string, WeatherSnapshot>();

/**
 * Fetches current weather from Open-Meteo (no API key, no cookies, no persistence).
 * Uses country-level capital/major city coordinates only to avoid exposing user location.
 */
export async function fetchRegionWeather(regionCode: string): Promise<WeatherSnapshot | null> {
  const code = regionCode.toUpperCase();
  const cached = memoryCache.get(code);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached;

  const coords = DEFAULT_COORDS[code] ?? DEFAULT_COORDS.CA;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
    '&current=temperature_2m,weather_code&timezone=auto';

  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const wmo = data.current?.weather_code;
    if (typeof temp !== 'number' || typeof wmo !== 'number') return null;
    const snapshot: WeatherSnapshot = {
      temperatureC: Math.round(temp),
      weatherCode: wmo,
      fetchedAt: Date.now()
    };
    memoryCache.set(code, snapshot);
    return snapshot;
  } catch {
    return null;
  }
}
