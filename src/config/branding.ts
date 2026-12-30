/**
 * Official distribution and branding guard.
 *
 * When running from an unofficial fork, third-party rehost, or modified local
 * build, official project branding, links, and maintainer identity are omitted
 * automatically in accordance with LEGAL.md Section 11.
 */
export interface BrandingInfo {
  official: boolean;
  appName: string;
  repoUrl: string | null;
  appUrl: string | null;
}

const OFFICIAL_HOSTS = new Set(['bwillou1.github.io', 'localhost', '127.0.0.1']);

function isOfficialRuntimeOrigin(): boolean {
  if (typeof window === 'undefined' || !window.location) return true;
  const { protocol, hostname } = window.location;
  // Native shells (Tizen/webOS file:// or Android WebViewAssetLoader) rely on __OFFICIAL_BUILD__.
  if (protocol === 'file:' || hostname === 'app-assets.androidplatform.net') return true;
  if (protocol === 'http:' || protocol === 'https:') {
    return OFFICIAL_HOSTS.has(hostname.toLowerCase());
  }
  return true;
}

export function getBranding(): BrandingInfo {
  const official =
    typeof __OFFICIAL_BUILD__ !== 'undefined' && __OFFICIAL_BUILD__ && isOfficialRuntimeOrigin();
  if (official) {
    return {
      official: true,
      appName: 'free-your-tv',
      repoUrl: 'https://github.com/Bwillou1/free-your-tv',
      appUrl: 'https://bwillou1.github.io/free-your-tv/app/'
    };
  }
  return {
    official: false,
    appName: 'Open TV Launcher',
    repoUrl: null,
    appUrl: null
  };
}
