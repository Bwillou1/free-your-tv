import { getAppBaseUrl } from './paths';

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;

  const register = () => {
    const url = new URL('sw.js', getAppBaseUrl());
    void navigator.serviceWorker.register(url).catch(() => {
      // The app remains usable without offline support.
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
