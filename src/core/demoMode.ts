import type { LiveChannel } from './iptvApi';

function detectDemoMode(): boolean {
  try {
    if ((window as unknown as { __FYTV_DEMO__?: boolean }).__FYTV_DEMO__ === true) return true;
    const raw = new URLSearchParams(window.location.search).get('demo')?.toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'yes';
  } catch {
    return false;
  }
}

const DEMO_MODE_ACTIVE = detectDemoMode();

/**
 * Returns true when launched with `?demo=1` (clean showcase mode:
 * US English locale, neutral original genre tiles, no third-party logos or apps,
 * and zero hardcoded video stream URLs).
 */
export function isDemoMode(): boolean {
  return DEMO_MODE_ACTIVE;
}

function makeBadgeSvg(label: string, accent: string, bg: string): string {
  const safe = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${bg}"/>` +
    `<stop offset="100%" stop-color="#09090b"/>` +
    `</linearGradient></defs>` +
    `<rect width="320" height="180" rx="18" fill="url(#g)"/>` +
    `<circle cx="48" cy="48" r="10" fill="${accent}" opacity="0.9"/>` +
    `<text x="160" y="100" text-anchor="middle" fill="#f4f4f5" font-family="system-ui,-apple-system,sans-serif" font-size="28" font-weight="700">${safe}</text>` +
    `<text x="160" y="130" text-anchor="middle" fill="${accent}" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="600" letter-spacing="2">DEMO STREAM</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface DemoSpec {
  id: string;
  name: string;
  short: string;
  category: string;
  accent: string;
  bg: string;
}

const DEMO_SPECS: readonly DemoSpec[] = [
  { id: 'demo:comedy.us', name: 'Comedy Night Live', short: 'Comedy', category: 'comedy', accent: '#fbbf24', bg: '#29200a' },
  { id: 'demo:news24.us', name: 'World News 24', short: 'News 24', category: 'news', accent: '#60a5fa', bg: '#0d1b2e' },
  { id: 'demo:cinema.us', name: 'Classic Cinema', short: 'Cinema', category: 'movies', accent: '#f472b6', bg: '#2a1020' },
  { id: 'demo:nature.us', name: 'Nature & Wildlife', short: 'Nature', category: 'documentary', accent: '#34d399', bg: '#09241b' },
  { id: 'demo:sports.us', name: 'Live Sports Arena', short: 'Sports', category: 'sports', accent: '#fb923c', bg: '#2b1608' },
  { id: 'demo:music.us', name: 'Acoustic Lounge', short: 'Music', category: 'music', accent: '#a78bfa', bg: '#1b1130' },
  { id: 'demo:kids.us', name: 'Kids & Family', short: 'Kids', category: 'kids', accent: '#facc15', bg: '#262208' },
  { id: 'demo:science.us', name: 'Science & Space', short: 'Science', category: 'science', accent: '#38bdf8', bg: '#092030' },
  { id: 'demo:weather.us', name: 'Weather Now', short: 'Weather', category: 'weather', accent: '#22d3ee', bg: '#072229' },
  { id: 'demo:indie.us', name: 'Indie Film Hub', short: 'Indie Film', category: 'movies', accent: '#e879f9', bg: '#27102c' },
  { id: 'demo:history.us', name: 'History Archive', short: 'History', category: 'documentary', accent: '#d6a36c', bg: '#241a0f' },
  { id: 'demo:latenight.us', name: 'Late Night Variety', short: 'Late Night', category: 'entertainment', accent: '#818cf8', bg: '#141731' },
  { id: 'demo:jazz.us', name: 'Jazz & Chill', short: 'Jazz', category: 'music', accent: '#c084fc', bg: '#1e102e' },
  { id: 'demo:travel.us', name: 'Travel Horizon', short: 'Travel', category: 'travel', accent: '#2dd4bf', bg: '#072623' },
  { id: 'demo:business.us', name: 'Market Brief', short: 'Markets', category: 'business', accent: '#4ade80', bg: '#0a2415' },
  { id: 'demo:general.us', name: 'Public Showcase', short: 'Public TV', category: 'general', accent: '#94a3b8', bg: '#161b24' }
];

/** Neutral placeholder channels for clean UI demos (zero external stream URLs). */
export const DEMO_CHANNELS: readonly LiveChannel[] = DEMO_SPECS.map((spec) => ({
  id: spec.id,
  name: spec.name,
  country: 'US',
  category: spec.category,
  categories: [spec.category],
  languages: ['eng'],
  logo: makeBadgeSvg(spec.short, spec.accent, spec.bg),
  streamUrl: '',
  quality: 'HD'
}));

/** Clean demo placeholder copy used in the ribbon/EPG header. */
export function getDemoNowPlaying(channelName: string): string {
  return `${channelName} - Live Preview`;
}
