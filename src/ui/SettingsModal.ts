import { PRIORITY_REGIONS } from '../config/regions';
import { getLocale, SUPPORTED_LOCALES, t, type Locale } from '../i18n';

export interface SettingsModalProps {
  activeRegion: string;
  onRegionChange: (code: string) => void;
  onLocaleChange: (locale: Locale) => void;
  onOpenPairing: () => void;
  onNextWallpaper: () => void;
  onOpenScreensaver: () => void;
  onClose: () => void;
}

export interface SettingsModalHandle {
  destroy: () => void;
}

export function openSettingsModal(props: SettingsModalProps): SettingsModalHandle {
  const isAndroidTv = Boolean(window.AndroidLauncher);
  const activeLocale = getLocale();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="glass-modal">
      <div class="glass-modal-header">
        <h2>${t('settings.title')}</h2>
        <button type="button" class="player-back-btn" data-role="close">${t('settings.close')}</button>
      </div>

      <div class="settings-section">
        <span class="settings-section-title">${t('settings.appSection')}</span>
        <div class="settings-row">
          <span>${t('settings.language')}</span>
          <div class="settings-pills">
            ${SUPPORTED_LOCALES.map(
              (l) => `
                <button
                  type="button"
                  class="settings-pill ${l.code === activeLocale ? 'active' : ''}"
                  data-locale="${l.code}"
                >${l.label}</button>
              `
            ).join('')}
          </div>
        </div>
        <div class="settings-row">
          <span>${t('settings.region')}</span>
          <select class="settings-select" data-role="region">
            ${PRIORITY_REGIONS.map(
              (r) =>
                `<option value="${r.code}" ${r.code === props.activeRegion ? 'selected' : ''}>${t(r.labelKey)}</option>`
            ).join('')}
          </select>
        </div>
        <button type="button" class="settings-action" data-role="pair">${t('settings.pair')}</button>
        <button type="button" class="settings-action" data-role="wallpaper">${t('settings.wallpaper')}</button>
        <button type="button" class="settings-action" data-role="screensaver">${t('settings.screensaver')}</button>
      </div>

      ${
        isAndroidTv
          ? `
        <div class="settings-section">
          <span class="settings-section-title">${t('settings.systemSection')}</span>
          <button type="button" class="settings-action" data-android="com.android.tv.settings">${t('settings.androidSettings')}</button>
          <button type="button" class="settings-action" data-android="com.android.settings">${t('settings.wifi')}</button>
          <button type="button" class="settings-action" data-android="display">${t('settings.display')}</button>
          <button type="button" class="settings-action" data-android="apps">${t('settings.manageApps')}</button>
        </div>
      `
          : ''
      }
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('[data-role="close"]')?.addEventListener('click', props.onClose);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) props.onClose();
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-locale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.locale as Locale | undefined;
      if (next) {
        props.onClose();
        props.onLocaleChange(next);
      }
    });
  });

  const regionSelect = overlay.querySelector<HTMLSelectElement>('[data-role="region"]');
  regionSelect?.addEventListener('change', () => {
    props.onRegionChange(regionSelect.value);
    props.onClose();
  });

  overlay.querySelector('[data-role="pair"]')?.addEventListener('click', () => {
    props.onClose();
    props.onOpenPairing();
  });

  overlay.querySelector('[data-role="wallpaper"]')?.addEventListener('click', () => {
    props.onNextWallpaper();
  });

  overlay.querySelector('[data-role="screensaver"]')?.addEventListener('click', () => {
    props.onClose();
    props.onOpenScreensaver();
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-android]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pkg = btn.dataset.android;
      if (pkg && window.AndroidLauncher?.launchApp) {
        window.AndroidLauncher.launchApp(pkg);
      }
    });
  });

  return { destroy: () => overlay.remove() };
}
