import { formatProgrammeTime, type Programme } from '../core/epg';
import type { LiveChannel } from '../core/iptvApi';
import { getLocale, t } from '../i18n';
import { escapeHtml, setSafeHtml } from './html';
import { focusAndCenter, focusElement } from './focus';

export function renderEpgStrip(
  container: HTMLElement,
  channel: LiveChannel | undefined,
  programmes: Programme[],
  focused = false,
  _loading = false
): void {
  const hadFocus = container.contains(document.activeElement);
  if (!channel) {
    container.innerHTML = '';
    container.hidden = true;
    container.closest('.tv-shell')?.classList.remove('has-epg-strip');
    return;
  }
  container.hidden = false;
  container.closest('.tv-shell')?.classList.add('has-epg-strip');
  const locale = getLocale();
  const current = programmes[0];
  const next = programmes[1];
  const nowTitle = current?.title ?? channel.name;

  setSafeHtml(container, `
    <div class="home-epg-channel-title">${escapeHtml(channel.name)}</div>
    <section class="home-epg ${focused ? 'is-focused' : ''}" data-role="epg-card" tabindex="0" aria-label="${escapeHtml(t('epg.title'))}: ${escapeHtml(channel.name)}">
      <div class="home-epg-left">
        <span class="home-epg-badge">${escapeHtml(t('epg.title'))}</span>
        <div class="home-epg-now">
          <span class="home-epg-live">${escapeHtml(t('hero.live'))}</span>
          <strong class="home-epg-now-title">${escapeHtml(nowTitle)}</strong>
        </div>
        ${next ? `
          <div class="home-epg-next">
            <span>${escapeHtml(formatProgrammeTime(next, locale))}</span>
            <strong>${escapeHtml(next.title)}</strong>
          </div>
        ` : ''}
      </div>
      <button type="button" class="epg-open" data-role="epg-open">${escapeHtml(t('epg.open'))}</button>
    </section>
  `);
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
