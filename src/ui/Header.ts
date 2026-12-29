import { getLocale, t } from '../i18n';
import { escapeHtml } from './html';

export interface HeaderProps {
  wallpaperCaption: string;
  weatherText?: string;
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
  container.innerHTML = `
    <header class="ag-header">
      <div class="ag-clock-block">
        <span class="ag-greeting" data-role="greeting">${getGreeting()}</span>
        <div class="ag-time-row">
          <span class="ag-time" data-role="clock">${formatClock()}</span>
          <span class="ag-divider" aria-hidden="true"></span>
          <span class="ag-date" data-role="date">${formatDate()}</span>
          ${props.weatherText ? `<span class="ag-divider" aria-hidden="true"></span><span class="ag-date" data-role="weather">${escapeHtml(props.weatherText)}</span>` : ''}
        </div>
      </div>

      <div class="ag-right-col">
        <div class="ag-actions">
          <button
            type="button"
            class="ag-circle-btn"
            data-role="settings-btn"
            aria-label="${t('nav.settings')}"
            title="${t('nav.settings')}"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
          </button>
        </div>
        ${props.wallpaperCaption ? `<span class="ag-wallpaper-caption">${escapeHtml(props.wallpaperCaption)}</span>` : ''}
      </div>
    </header>
  `;

  container.querySelector('[data-role="settings-btn"]')?.addEventListener('click', props.onOpenSettings);
}
