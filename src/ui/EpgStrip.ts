import { formatProgrammeTime, type Programme } from '../core/epg';
import type { LiveChannel } from '../core/iptvApi';
import { getLocale, t } from '../i18n';
import { escapeHtml } from './html';
import { focusAndCenter, focusElement } from './focus';

export function renderEpgStrip(
  container: HTMLElement,
  channel: LiveChannel | undefined,
  programmes: Programme[],
  focused = false,
  loading = false
): void {
  const hadFocus = container.contains(document.activeElement);
  if (!channel) {
    container.innerHTML = '';
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const locale = getLocale();
  container.innerHTML = `
    <section class="home-epg ${focused ? 'is-focused' : ''}" data-role="epg-card" tabindex="0" aria-label="${escapeHtml(t('epg.title'))}: ${escapeHtml(channel.name)}">
      <div class="home-epg-heading">
        <span>${t('epg.title')}</span>
        <strong>${escapeHtml(channel.name)}</strong>
      </div>
      <div class="home-epg-programmes">
        ${loading
          ? `<span class="epg-loading">${t('epg.loading')}</span>`
          : programmes.length > 0
            ? programmes
                .map((programme, index) => `
                  <div class="home-epg-programme ${index === 0 ? 'current' : ''}">
                    <span>${index === 0 ? t('epg.current') : escapeHtml(formatProgrammeTime(programme, locale))}</span>
                    <strong>${escapeHtml(programme.title)}</strong>
                  </div>
                `)
                .join('')
            : `<span>${t('epg.noData')}</span>`}
      </div>
      <button type="button" class="epg-open" data-role="epg-open">${t('epg.open')}</button>
    </section>
  `;
  if (focused && hadFocus) {
    focusElement(container.querySelector<HTMLElement>('[data-role="epg-card"]'));
  }
}

export function focusEpgStrip(container: HTMLElement): void {
  const card = container.querySelector<HTMLElement>('[data-role="epg-card"]');
  if (!card) return;
  card.classList.add('is-focused');
  focusAndCenter(card);
}
