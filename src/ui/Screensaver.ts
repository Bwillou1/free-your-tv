import { getLocale, t } from '../i18n';

export interface ScreensaverHandle {
  destroy: () => void;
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

  const update = (): void => {
    const now = new Date();
    const clock = overlay.querySelector<HTMLElement>('[data-role="clock"]');
    const date = overlay.querySelector<HTMLElement>('[data-role="date"]');
    if (clock) {
      clock.textContent = now.toLocaleTimeString(getLocale(), {
        hour: '2-digit',
        minute: '2-digit',
        hour12: getLocale() === 'en'
      });
    }
    if (date) {
      date.textContent = now.toLocaleDateString(getLocale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      });
    }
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
