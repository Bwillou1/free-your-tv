import { getLocale, SUPPORTED_LOCALES, t, type Locale } from '../i18n';

export interface HeaderProps {
  wallpaperCaption: string;
  onLocaleChange: (locale: Locale) => void;
  onOpenPairing: () => void;
  onOpenSettings: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return t('greeting.morning');
  if (hour < 18) return t('greeting.afternoon');
  return t('greeting.evening');
}

function formatClock(): string {
  return new Date().toLocaleTimeString(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: getLocale() === 'en'
  });
}

function formatDate(): string {
  return new Date()
    .toLocaleDateString(getLocale(), {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    })
    .toUpperCase();
}

export function renderHeader(container: HTMLElement, props: HeaderProps): void {
  const activeLocale = getLocale();

  container.innerHTML = `
    <header class="ag-header">
      <div class="ag-clock-block">
        <span class="ag-greeting" data-role="greeting">${getGreeting()}</span>
        <div class="ag-time-row">
          <span class="ag-time" data-role="clock">${formatClock()}</span>
          <span class="ag-divider" aria-hidden="true"></span>
          <span class="ag-date" data-role="date">${formatDate()}</span>
        </div>
      </div>

      <div class="ag-right-col">
        <div class="ag-actions">
          <button
            type="button"
            class="ag-circle-btn"
            data-role="lang-cycle"
            aria-label="${t('nav.language')}"
            title="${t('nav.language')}: ${activeLocale.toUpperCase()}"
          >
            <span class="ag-lang-code">${activeLocale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            class="ag-circle-btn"
            data-role="pair-btn"
            aria-label="${t('nav.pair')}"
            title="${t('nav.pair')}"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v.01"/><path d="M20 20h.01"/><path d="M14 20h3"/>
            </svg>
          </button>

          <button
            type="button"
            class="ag-circle-btn"
            data-role="settings-btn"
            aria-label="${t('nav.settings')}"
            title="${t('nav.settings')}"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
        ${props.wallpaperCaption ? `<span class="ag-wallpaper-caption">${props.wallpaperCaption}</span>` : ''}
      </div>
    </header>
  `;

  container.querySelector('[data-role="lang-cycle"]')?.addEventListener('click', () => {
    const idx = SUPPORTED_LOCALES.findIndex((l) => l.code === activeLocale);
    const next = SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.length].code;
    props.onLocaleChange(next);
  });

  container.querySelector('[data-role="pair-btn"]')?.addEventListener('click', props.onOpenPairing);
  container.querySelector('[data-role="settings-btn"]')?.addEventListener('click', props.onOpenSettings);
}
