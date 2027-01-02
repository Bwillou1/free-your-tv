import { getLocale, t } from '../i18n';

export interface ScreensaverHandle {
  destroy: () => void;
}

const clockFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function formatter(
  cache: Map<string, Intl.DateTimeFormat>,
  locale: string,
  init: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  // Include every option (notably seconds) so differently formatted clocks
  // can never share an entry accidentally.
  const key = `${locale}|${JSON.stringify(init)}`;
  let value = cache.get(key);
  if (!value) {
    value = new Intl.DateTimeFormat(locale, init);
    cache.set(key, value);
  }
  return value;
}

export function openScreensaver(onClose: () => void): ScreensaverHandle {
  const overlay = document.createElement('div');
  overlay.className = 'screensaver-overlay';
  overlay.innerHTML = `
    <button type="button" class="player-back-btn screensaver-close" data-role="close">${t('player.back')}</button>
    <time class="screensaver-clock" data-role="clock"></time>
    <p class="screensaver-date" data-role="date"></p>
  `;
  document.body.appendChild(overlay);

  let lastClockText = '';
  let lastDateText = '';
  const update = (): void => {
    const now = new Date();
    const locale = getLocale();
    const clockText = formatter(clockFormatters, locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: locale === 'en'
    }).format(now);
    const dateText = formatter(dateFormatters, locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).format(now);
    if (clockText === lastClockText && dateText === lastDateText) return;
    const clock = overlay.querySelector<HTMLElement>('[data-role="clock"]');
    const date = overlay.querySelector<HTMLElement>('[data-role="date"]');
    if (clock && clockText !== lastClockText) clock.textContent = clockText;
    if (date && dateText !== lastDateText) date.textContent = dateText;
    lastClockText = clockText;
    lastDateText = dateText;
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' || event.key === 'Backspace') onClose();
  };
  const onClick = (event: MouseEvent): void => {
    if (event.target === overlay) onClose();
  };
  overlay.querySelector('[data-role="close"]')?.addEventListener('click', onClose);
  overlay.addEventListener('click', onClick);
  window.addEventListener('keydown', onKeyDown);
  const timer = window.setInterval(update, 1000);
  update();

  return {
    destroy: () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    }
  };
}
