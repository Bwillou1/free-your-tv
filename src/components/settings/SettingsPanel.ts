import { toDataURL } from 'qrcode';
import { getBranding } from '../../config/branding';
import { PRIORITY_REGIONS } from '../../config/regions';
import { WALLPAPERS } from '../../config/wallpapers';
import {
  WALLPAPER_INTERVAL_OPTIONS,
  TEXT_SCALE_OPTIONS,
  VIDEO_QUALITY_OPTIONS,
  type TvPreferences,
  type TvPreferencesPatch
} from '../../core/preferences';
import { getLocale, SUPPORTED_LOCALES, t, type Locale } from '../../i18n';
import { getRemoteUrl } from '../../pwa/paths';
import type { PairingStatus } from '../../sync/PairingTypes';
import type { RemoteCommand } from '../../sync/protocol';
import { buildPairingUrl, formatShortPairCode } from '../../sync/protocol';
import type { PendingPairingRequest, TvPairingController } from '../../sync/TvPairingController';
import {
  addCustomStream,
  clearCustomStreams,
  loadCustomStreams,
  removeCustomStream
} from '../../core/customStreams';
import {
  subscribeToStreamGuard,
  type StreamGuardStatus
} from '../../streams/streamGuard';
import { escapeHtml } from '../../ui/html';
import { focusElement, scrollElementIntoView } from '../../ui/focus';
import {
  ANDROID_SECTIONS,
  androidFallbackHtml,
  bindAndroidFallback,
  hasAndroidTvBridge,
  openNativeAndroidSettings,
  type AndroidSection
} from './android';

export interface SettingsPanelProps {
  getPreferences: () => TvPreferences;
  pairing: TvPairingController;
  getPseudonym: () => string;
  getShieldStatus: () => StreamGuardStatus;
  onPreferencesChange: (patch: TvPreferencesPatch) => void;
  onDetectRegion: () => Promise<{ ok: boolean; region?: string; vpnDetected?: boolean }>;
  onClearLocalData: () => Promise<void>;
  onSynchronizeShield: () => void;
  onOpenScreensaver: () => void;
  onRemoteCommand: (command: RemoteCommand, value?: string) => void;
  onClose: () => void;
}

export interface SettingsPanelHandle {
  destroy: () => void;
  refresh: () => void;
}

function intervalLabel(minutes: number): string {
  return t(`settings.interval.${minutes}`);
}

export function openSettingsPanel(props: SettingsPanelProps): SettingsPanelHandle {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay settings-overlay';
  document.body.appendChild(overlay);

  let pairingUrl = '';
  let advancedOpen = false;
  let pairingOpen = false;
  let androidSection: AndroidSection = 'tv';
  let androidNotice = '';
  let pairingStarted = false;
  let pairingStatus: PairingStatus = 'connecting';
  let qrDataUrl = '';
  let repoQrDataUrl = '';
  let verificationCode = 'TV';
  let pendingRequest: PendingPairingRequest | null = null;
  let pairingTokenExpiresAt: number | undefined;
  let pairingQrGeneration = 0;
  const branding = getBranding();
  let shieldStatus = props.getShieldStatus();
  let destroyed = false;
  let clearDataArmed = false;
  let clearDataBusy = false;
  let customStreamNotice = '';

  let pairingQrError = false;

  const refreshPairingQr = (): void => {
    const payload = props.pairing.payload;
    if (!payload.pairToken) return;
    pairingTokenExpiresAt = payload.expiresAt;
    pairingUrl = buildPairingUrl(payload, getRemoteUrl().toString());
    const generation = ++pairingQrGeneration;
    qrDataUrl = '';
    pairingQrError = false;
    void toDataURL(pairingUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#09090b', light: '#ffffff' }
    })
      .then((dataUrl) => {
        if (destroyed || generation !== pairingQrGeneration) return;
        qrDataUrl = dataUrl;
        pairingQrError = false;
        updatePairing();
      })
      .catch(() => {
        if (destroyed || generation !== pairingQrGeneration) return;
        qrDataUrl = '';
        pairingQrError = true;
        updatePairing();
      });
    void formatShortPairCode(payload.pairToken, payload.tvPublicKey)
      .then((code) => {
        if (destroyed || generation !== pairingQrGeneration) return;
        verificationCode = code;
        updatePairing();
      })
      .catch(() => undefined);
  };

  const startPairingIfNeeded = (): void => {
    if (pairingStarted) return;
    pairingStarted = true;
    // Opening the pairing screen issues a fresh TTL-bound token (F1); the
    // payload subscription below regenerates the QR when it rotates.
    props.pairing.openPairingWindow();
    refreshPairingQr();
  };

  const shortPairCode = (): string => verificationCode;

  const template = (): string => {
    const activeLocale = getLocale();
    const preferences = props.getPreferences();
    const pseudonym = props.getPseudonym();
    return `
      <section class="glass-modal settings-panel-wide" role="dialog" aria-modal="true" aria-label="${t('settings.title')}">
        <div class="glass-modal-header settings-sticky-header">
          <h2>${t('settings.title')}</h2>
          <button type="button" class="player-back-btn" data-role="close">${t('settings.close')}</button>
        </div>

        <div class="settings-section">
          <span class="settings-section-title">${t('settings.appSection')}</span>
          <div class="settings-row">
            <span>${t('settings.language')}</span>
            <div class="settings-pills">
              ${SUPPORTED_LOCALES.map(
                (locale) => `
                  <button type="button" class="settings-pill ${locale.code === activeLocale ? 'active' : ''}" data-locale="${locale.code}">
                    ${locale.label}
                  </button>`
              ).join('')}
            </div>
          </div>
          <div class="settings-row">
            <span>${t('settings.region')}</span>
            <select class="settings-select" data-role="region" aria-label="${t('settings.region')}">
              ${PRIORITY_REGIONS.map(
                (region) => `<option value="${region.code}" ${region.code === preferences.region ? 'selected' : ''}>${t(region.labelKey)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="settings-row">
            <label for="settings-video-quality">${t('settings.videoQuality')}</label>
            <select id="settings-video-quality" class="settings-select" data-role="video-quality">
              ${VIDEO_QUALITY_OPTIONS.map(
                (quality) => `<option value="${quality}" ${quality === preferences.videoQuality ? 'selected' : ''}>${t(`settings.videoQualityOption.${quality}`)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="settings-row">
            <label for="settings-text-scale">${t('settings.textSize')}</label>
            <select id="settings-text-scale" class="settings-select" data-role="text-scale">
              ${TEXT_SCALE_OPTIONS.map(
                (scale) => `<option value="${scale}" ${scale === preferences.textScale ? 'selected' : ''}>${t(`settings.textScale.${scale}`)}</option>`
              ).join('')}
            </select>
          </div>

          <button type="button" class="settings-action settings-action-quiet" data-role="toggle-pairing">${pairingOpen ? t('settings.close') : t('nav.pair')}</button>
          <div class="settings-pairing" data-role="pairing" ${pairingOpen ? '' : 'hidden'}>
            <div class="settings-pairing-heading">
              <span class="settings-section-title">${t('pairing.title')}</span>
              <span class="pairing-status" data-role="pairing-status"></span>
            </div>
            <div class="settings-pairing-layout">
              <div class="pairing-qr" data-role="pairing-qr">${
                qrDataUrl
                  ? `<img src="${qrDataUrl}" alt="${t('pairing.title')}" width="240" height="240" />`
                  : pairingQrError
                    ? `<span class="pairing-qr-fallback">${escapeHtml(shortPairCode())}</span>`
                    : `<span class="spinner" aria-hidden="true"></span>`
              }</div>
              <div class="settings-pairing-copy">
                <p class="glass-modal-text">${t('pairing.subtitle')}</p>
                <span class="pairing-code-label">${t('pairing.session')}</span>
                <strong class="pairing-session-value" data-role="pairing-session">${shortPairCode()}</strong>
                ${pairingTokenExpiresAt ? `<span class="pairing-code-label">${t('pairing.expiresIn', { minutes: Math.max(1, Math.ceil((pairingTokenExpiresAt - Date.now()) / 60_000)) })}</span>` : ''}
                ${pseudonym ? `<span class="pairing-code-label">${t('profile.label')}</span><strong class="pairing-session-value" data-role="tv-pseudonym">${escapeHtml(pseudonym)}</strong>` : ''}
                <button type="button" class="settings-action" data-role="copy-link">${t('pairing.copy')}</button>
              </div>
            </div>
            ${pendingRequest ? `
            <div class="settings-pairing-consent" role="alertdialog" aria-label="${t('pairing.consentTitle')}">
              <strong>${t('pairing.consentTitle')}</strong>
              <p class="glass-modal-text">${t('pairing.consentBody', { code: `${pendingRequest.publicKey.slice(0, 8)}…${pendingRequest.publicKey.slice(-4)}` })}</p>
              <div class="settings-pairing-consent-actions">
                <button type="button" class="settings-action" data-role="accept-pairing">${t('pairing.accept')}</button>
                <button type="button" class="settings-action settings-action-quiet" data-role="reject-pairing">${t('pairing.reject')}</button>
              </div>
            </div>` : ''}
            <button type="button" class="settings-action settings-action-quiet" data-role="stop-pairing">${t('settings.stopPairing')}</button>
          </div>

          <div class="settings-subsection">
            <span class="settings-section-title">${t('settings.wallpaperSection')}</span>
            <div class="wallpaper-grid" role="listbox" aria-label="${t('settings.wallpaperChoice')}">
              ${WALLPAPERS.map(
                (wallpaper, index) => {
                  const isLiteTv =
                    document.documentElement.classList.contains('platform-tizen') ||
                    document.documentElement.classList.contains('platform-webos') ||
                    document.documentElement.classList.contains('platform-androidtv');
                  return `
                  <button
                    type="button"
                    class="wallpaper-thumb ${isLiteTv ? 'wallpaper-thumb-lite' : ''} ${index === preferences.wallpaperIndex ? 'active' : ''}"
                    data-wallpaper-index="${index}"
                    role="option"
                    aria-selected="${index === preferences.wallpaperIndex}"
                    title="${escapeHtml(wallpaper.caption)}"
                  >
                    ${isLiteTv ? '' : `<img src="${escapeHtml(wallpaper.url)}" alt="${escapeHtml(wallpaper.caption)}" loading="lazy" decoding="async" />`}
                    <span class="wallpaper-thumb-caption">${escapeHtml(wallpaper.caption)}</span>
                  </button>`;
                }
              ).join('')}
            </div>
            <div class="settings-row">
              <label for="settings-wallpaper-interval">${t('settings.wallpaperInterval')}</label>
              <select id="settings-wallpaper-interval" class="settings-select" data-role="wallpaper-interval">
                ${WALLPAPER_INTERVAL_OPTIONS.map(
                  (minutes) => `<option value="${minutes}" ${minutes === preferences.wallpaperIntervalMinutes ? 'selected' : ''}>${intervalLabel(minutes)}</option>`
                ).join('')}
              </select>
            </div>
            <button type="button" class="settings-action settings-action-quiet" data-role="screensaver">${t('settings.screensaver')}</button>
          </div>
        </div>

        <div class="settings-section">
          <span class="settings-section-title">${t('settings.customStreamsSection')}</span>
          <p class="settings-credits-text">${t('settings.customStreamsNotice')}</p>
          <div class="settings-custom-form">
            <input type="text" class="settings-select" data-role="custom-stream-name" placeholder="${escapeHtml(t('settings.customStreamName'))}" maxlength="80" />
            <input type="url" class="settings-select" data-role="custom-stream-url" placeholder="https://example.org/stream.m3u8" />
            <label class="settings-toggle-row">
              <span>${t('settings.customStreamConfirm')}</span>
              <input type="checkbox" data-role="custom-stream-accept" />
            </label>
            <button type="button" class="settings-action settings-action-quiet" data-role="custom-stream-add">${t('settings.customStreamAdd')}</button>
            ${customStreamNotice ? `<p class="settings-credits-text">${escapeHtml(customStreamNotice)}</p>` : ''}
          </div>
          ${(() => {
            const customEntries = loadCustomStreams();
            if (customEntries.length === 0) {
              return `<p class="settings-credits-text">${t('settings.customStreamsEmpty')}</p>`;
            }
            return `
              <ul class="settings-custom-list">
                ${customEntries
                  .map(
                    (entry) => `
                  <li class="settings-row">
                    <span><strong>${escapeHtml(entry.name)}</strong> <small>(${escapeHtml(t('settings.customStreamBadge'))})</small></span>
                    <button type="button" class="settings-pill" data-remove-custom="${escapeHtml(entry.id)}">${t('settings.customStreamRemove')}</button>
                  </li>`
                  )
                  .join('')}
              </ul>
              <button type="button" class="settings-action settings-action-quiet" data-role="custom-stream-clear">${t('settings.customStreamsClearAll')}</button>
            `;
          })()}
        </div>

        <div class="settings-section">
          <span class="settings-section-title">${t('settings.privacySection')}</span>
          <p class="settings-credits-text">${t('settings.clearDataHint')}</p>
          <button type="button" class="settings-action settings-action-quiet" data-role="clear-local-data" ${clearDataBusy ? 'disabled' : ''}>
            ${clearDataBusy ? t('settings.clearDataBusy') : clearDataArmed ? t('settings.clearDataConfirm') : t('settings.clearData')}
          </button>
        </div>

        <div class="settings-section settings-credits-section">
          <span class="settings-section-title">${t('settings.legalSection')}</span>
          <div class="settings-credits-layout">
            ${branding.official ? '<div class="settings-repo-qr" data-role="repo-qr" aria-label="GitHub repository QR code"></div>' : ''}
            <div class="settings-credits-copy">
              <p class="settings-credits-text">${branding.official ? t('settings.licenseText') : 'Unofficial modified build. Original code © 2026 William Guindon (MIT License).'}</p>
              <p class="settings-credits-text">${t('settings.creditsText')}</p>
              <nav class="settings-credits-links" aria-label="Project links">
                ${
                  branding.official && branding.repoUrl && branding.appUrl
                    ? `<a class="settings-credits-link" href="${branding.repoUrl}" target="_blank" rel="noopener noreferrer">GitHub</a>
                <span class="settings-credits-sep" aria-hidden="true">/</span>
                <a class="settings-credits-link" href="${branding.appUrl}?lang=${encodeURIComponent(activeLocale)}&region=${encodeURIComponent(preferences.region)}" target="_blank" rel="noopener noreferrer">${escapeHtml(activeLocale.toUpperCase())}-${escapeHtml(preferences.region)}</a>
                <span class="settings-credits-sep" aria-hidden="true">/</span>`
                    : ''
                }
                <a class="settings-credits-link" href="https://github.com/iptv-org/database" target="_blank" rel="noopener noreferrer">${t('settings.creditsLink')}</a>
              </nav>
            </div>
          </div>
        </div>

        ${hasAndroidTvBridge() ? `
        <div class="settings-section">
          <label class="settings-toggle-row">
            <span>${t('settings.advanced')}</span>
            <input type="checkbox" class="settings-switch" data-role="advanced" ${advancedOpen ? 'checked' : ''} />
          </label>
          <p class="glass-modal-text">${t('settings.advancedHint')}</p>
          <div class="android-panel" data-role="android-panel" ${advancedOpen ? '' : 'hidden'}>
            <div class="android-section-grid">
              ${ANDROID_SECTIONS.map((section) => {
                const label = section === 'tv'
                  ? t('settings.androidSettings')
                  : section === 'remote'
                    ? t('remote.remoteTab')
                    : t(`android.${section}`);
                return `<button type="button" class="android-section-button ${section === androidSection ? 'active' : ''}" data-android-section="${section}">${label}</button>`;
              }).join('')}
            </div>
            <div class="android-detail" data-role="android-detail"></div>
          </div>
        </div>
        ` : ''}
      </section>
    `;
  };

  const getFocusedSelector = (): string | null => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || !overlay.contains(active)) return null;
    if (active.dataset.role) return `[data-role="${CSS.escape(active.dataset.role)}"]`;
    if (active.dataset.locale) return `[data-locale="${CSS.escape(active.dataset.locale)}"]`;
    if (active.dataset.wallpaperIndex) {
      return `[data-wallpaper-index="${CSS.escape(active.dataset.wallpaperIndex)}"]`;
    }
    if (active.dataset.textScale) return `[data-text-scale="${CSS.escape(active.dataset.textScale)}"]`;
    if (active.dataset.wallpaperInterval) {
      return `[data-wallpaper-interval="${CSS.escape(active.dataset.wallpaperInterval)}"]`;
    }
    return null;
  };

  const render = (): void => {
    if (destroyed) return;
    const focusSelector = getFocusedSelector();
    const scrollTop = overlay.scrollTop;
    overlay.innerHTML = template();
    const pseudonymElement = overlay.querySelector<HTMLElement>('[data-role="tv-pseudonym"]');
    if (pseudonymElement) pseudonymElement.textContent = props.getPseudonym() || t('profile.notSet');
    bind();
    updatePairing();
    updateShield();
    renderAndroidDetail();
    overlay.scrollTop = scrollTop;
    if (focusSelector) {
      overlay.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
    }
  };

  const bind = (): void => {
    overlay.querySelector('[data-role="close"]')?.addEventListener('click', props.onClose);
    overlay.querySelectorAll<HTMLButtonElement>('[data-locale]').forEach((button) => {
      button.addEventListener('click', () => {
        const locale = button.dataset.locale as Locale | undefined;
        if (!locale) return;
        props.onPreferencesChange({ locale });
      });
    });
    overlay.querySelector<HTMLSelectElement>('[data-role="region"]')?.addEventListener('change', (event) => {
      const region = (event.currentTarget as HTMLSelectElement).value;
      // Defer re-render one tick so Android WebView closes the native <select> picker cleanly.
      window.setTimeout(() => {
        if (!destroyed) props.onPreferencesChange({ region });
      }, 0);
    });
    overlay.querySelectorAll<HTMLImageElement>('.wallpaper-thumb img').forEach((img) => {
      img.addEventListener('error', () => {
        img.closest('.wallpaper-thumb')?.classList.add('wallpaper-thumb-lite');
        img.remove();
      });
    });
    overlay.querySelector('[data-role="custom-stream-add"]')?.addEventListener('click', () => {
      const nameInput = overlay.querySelector<HTMLInputElement>('[data-role="custom-stream-name"]');
      const urlInput = overlay.querySelector<HTMLInputElement>('[data-role="custom-stream-url"]');
      const acceptInput = overlay.querySelector<HTMLInputElement>('[data-role="custom-stream-accept"]');
      const result = addCustomStream(
        nameInput?.value ?? '',
        urlInput?.value ?? '',
        Boolean(acceptInput?.checked)
      );
      if (!result.ok) {
        customStreamNotice = result.error;
      } else {
        customStreamNotice = t('settings.customStreamAdded');
      }
      render();
    });
    overlay.querySelectorAll<HTMLButtonElement>('[data-remove-custom]').forEach((button) => {
      button.addEventListener('click', () => {
        const id = button.dataset.removeCustom;
        if (!id) return;
        removeCustomStream(id);
        customStreamNotice = '';
        render();
      });
    });
    overlay.querySelector('[data-role="custom-stream-clear"]')?.addEventListener('click', () => {
      clearCustomStreams();
      customStreamNotice = '';
      render();
    });
    overlay.querySelector('[data-role="clear-local-data"]')?.addEventListener('click', () => {
      if (clearDataBusy) return;
      if (!clearDataArmed) {
        clearDataArmed = true;
        render();
        return;
      }
      clearDataBusy = true;
      render();
      void props.onClearLocalData();
    });
    overlay.querySelector<HTMLSelectElement>('[data-role="video-quality"]')?.addEventListener('change', (event) => {
      const value = (event.currentTarget as HTMLSelectElement).value as TvPreferencesPatch['videoQuality'];
      window.setTimeout(() => {
        if (!destroyed) props.onPreferencesChange({ videoQuality: value });
      }, 0);
    });
    overlay.querySelector<HTMLSelectElement>('[data-role="text-scale"]')?.addEventListener('change', (event) => {
      const value = (event.currentTarget as HTMLSelectElement).value as TvPreferencesPatch['textScale'];
      window.setTimeout(() => {
        if (!destroyed) props.onPreferencesChange({ textScale: value });
      }, 0);
    });
    overlay.querySelectorAll<HTMLButtonElement>('[data-wallpaper-index]').forEach((button) => {
      button.addEventListener('click', () => {
        const idx = Number(button.dataset.wallpaperIndex);
        if (Number.isInteger(idx)) {
          props.onPreferencesChange({ wallpaperIndex: idx });
        }
      });
    });
    overlay.querySelector<HTMLSelectElement>('[data-role="wallpaper-interval"]')?.addEventListener('change', (event) => {
      const value = Number((event.currentTarget as HTMLSelectElement).value);
      window.setTimeout(() => {
        if (!destroyed) props.onPreferencesChange({ wallpaperIntervalMinutes: value });
      }, 0);
    });
    overlay.querySelector('[data-role="screensaver"]')?.addEventListener('click', () => {
      props.onClose();
      props.onOpenScreensaver();
    });
    overlay.querySelector('[data-role="sync-shield"]')?.addEventListener('click', props.onSynchronizeShield);
    overlay.querySelector<HTMLInputElement>('[data-role="advanced"]')?.addEventListener('change', (event) => {
      advancedOpen = (event.currentTarget as HTMLInputElement).checked;
      render();
    });
    overlay.querySelectorAll<HTMLButtonElement>('[data-android-section]').forEach((button) => {
      button.addEventListener('click', () => {
        androidSection = button.dataset.androidSection as AndroidSection;
        androidNotice = '';
        overlay.querySelectorAll('[data-android-section]').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        renderAndroidDetail();
      });
    });
    overlay.querySelector('[data-role="toggle-pairing"]')?.addEventListener('click', () => {
      pairingOpen = !pairingOpen;
      if (pairingOpen) {
        startPairingIfNeeded();
      } else {
        pairingStarted = false;
        props.pairing.closePairingWindow();
      }
      render();
      updatePairing();
    });
    overlay.querySelector('[data-role="accept-pairing"]')?.addEventListener('click', () => {
      props.pairing.acceptPendingPairing();
      render();
    });
    overlay.querySelector('[data-role="reject-pairing"]')?.addEventListener('click', () => {
      props.pairing.rejectPendingPairing();
      render();
    });
    overlay.querySelector('[data-role="stop-pairing"]')?.addEventListener('click', () => {
      // Revoke the authorized phone + bootstrap token from Settings (F1).
      props.pairing.revokePairing();
      pairingStarted = false;
      pairingOpen = false;
      pairingTokenExpiresAt = undefined;
      render();
    });
    overlay.querySelector('[data-role="copy-link"]')?.addEventListener('click', () => {
      if (!navigator.clipboard) return;
      const urlToCopy = pairingUrl || buildPairingUrl(props.pairing.payload, getRemoteUrl().toString());
      void navigator.clipboard.writeText(urlToCopy).then(() => {
        const button = overlay.querySelector<HTMLButtonElement>('[data-role="copy-link"]');
        if (button) button.textContent = t('pairing.copied');
      });
    });
  };

  const updatePairing = (): void => {
    if (destroyed) return;
    const status = overlay.querySelector<HTMLElement>('[data-role="pairing-status"]');
    if (status) {
      status.textContent = t(`pairing.status.${pairingStatus}`);
      status.dataset.status = pairingStatus;
    }
    const qr = overlay.querySelector<HTMLElement>('[data-role="pairing-qr"]');
    if (qr) {
      if (qrDataUrl) {
        qr.innerHTML = `<img src="${qrDataUrl}" alt="${t('pairing.title')}" width="240" height="240" />`;
      } else if (pairingQrError) {
        qr.innerHTML = `<span class="pairing-qr-fallback">${escapeHtml(shortPairCode())}</span>`;
      }
    }
    const repoQr = overlay.querySelector<HTMLElement>('[data-role="repo-qr"]');
    if (repoQr && repoQrDataUrl) {
      repoQr.innerHTML = `<img src="${repoQrDataUrl}" alt="GitHub Bwillou1/free-your-tv" width="80" height="80" />`;
    }
  };

  const updateShield = (): void => {
    if (destroyed) return;
    shieldStatus = props.getShieldStatus();
    const status = overlay.querySelector<HTMLElement>('[data-role="shield-status"]');
    if (status) {
      status.textContent = t(`shield.status.${shieldStatus.status}`);
      status.dataset.status = shieldStatus.status;
    }
    const synced = overlay.querySelector<HTMLElement>('[data-role="shield-synced"]');
    if (synced) {
      synced.textContent = shieldStatus.lastSyncedAt
        ? `${t('shield.lastSynced')}: ${new Date(shieldStatus.lastSyncedAt).toLocaleString(getLocale())}`
        : t('shield.neverSynced');
    }
  };

  const renderAndroidDetail = (): void => {
    const detail = overlay.querySelector<HTMLElement>('[data-role="android-detail"]');
    if (!detail) return;
    const label = androidSection === 'tv'
      ? t('settings.androidSettings')
      : androidSection === 'remote'
        ? t('remote.remoteTab')
        : t(`android.${androidSection}`);
    const nativeAvailable = Boolean(
      window.AndroidLauncher?.launchSystemSettings || window.AndroidLauncher?.launchApp
    );
    detail.innerHTML = `
      <h3>${label}</h3>
      <p class="glass-modal-text">${t('android.nativeHint')}</p>
      ${androidFallbackHtml(androidSection, pairingStatus)}
      ${nativeAvailable ? `<button type="button" class="settings-action" data-role="native-open">${t('settings.nativeOpen')}</button>` : ''}
      ${androidNotice ? `<p class="android-notice">${androidNotice}</p>` : ''}
    `;
    bindAndroidFallback(detail, androidSection, renderAndroidDetail, props.onRemoteCommand);
    detail.querySelector('[data-role="native-open"]')?.addEventListener('click', () => {
      const opened = openNativeAndroidSettings(androidSection);
      androidNotice = opened ? t('android.nativeOpened') : t('android.nativeUnavailable');
      renderAndroidDetail();
    });
  };

  const onNavigationKey = (event: KeyboardEvent): void => {
    if (destroyed) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
      return;
    }
    const active = document.activeElement as HTMLElement | null;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const isTextInput =
      active &&
      active.tagName === 'INPUT' &&
      ['text', 'url', 'search', 'email', 'password'].includes((active as HTMLInputElement).type);
    if (isTextInput && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return;
    const focusable = Array.from(
      overlay.querySelectorAll<HTMLElement>('button, select, input, [tabindex="0"]')
    ).filter((element) => {
      return !element.closest('[hidden]') && !(element as HTMLButtonElement).disabled && element.tabIndex >= 0;
    });
    if (focusable.length === 0) return;
    event.preventDefault();
    const activeIndex = focusable.indexOf(active as HTMLElement);
    let next: HTMLElement | undefined;
    if (activeIndex < 0) {
      next = event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? focusable[0]
        : focusable[focusable.length - 1];
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = Math.max(0, Math.min(focusable.length - 1, activeIndex + offset));
      next = focusable[nextIndex];
    } else {
      const curRect = active!.getBoundingClientRect();
      const curCenterX = curRect.left + curRect.width / 2;
      const isDown = event.key === 'ArrowDown';
      const candidates = focusable
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter(({ el, rect }) =>
          el !== active &&
          (isDown ? rect.top >= curRect.top + 8 : rect.bottom <= curRect.bottom - 8)
        );
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const dyA = isDown ? a.rect.top - curRect.bottom : curRect.top - a.rect.bottom;
          const dyB = isDown ? b.rect.top - curRect.bottom : curRect.top - b.rect.bottom;
          const rowDiff = Math.abs(dyA - dyB);
          if (rowDiff > 16) return dyA - dyB;
          const dxA = Math.abs(a.rect.left + a.rect.width / 2 - curCenterX);
          const dxB = Math.abs(b.rect.left + b.rect.width / 2 - curCenterX);
          return dxA - dxB;
        });
        next = candidates[0].el;
      }
    }
    if (!next) return;
    focusElement(next);
    scrollElementIntoView(next, false);
  };

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) props.onClose();
  });
  window.addEventListener('keydown', onNavigationKey);

  const unsubscribe = props.pairing.subscribe((status) => {
    pairingStatus = status;
    updatePairing();
  });
  const unsubscribePending = props.pairing.subscribePairingRequests((request) => {
    pendingRequest = request;
    if (!destroyed) render();
  });
  const unsubscribePayload = props.pairing.subscribePairingPayload((payload) => {
    if (!payload.pairToken) return;
    pairingTokenExpiresAt = payload.expiresAt;
    if (pairingOpen) refreshPairingQr();
  });
  const unsubscribeShield = subscribeToStreamGuard((status) => {
    shieldStatus = status;
    updateShield();
  });

  if (branding.official && branding.repoUrl) {
    void toDataURL(branding.repoUrl, {
      width: 80,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#09090b', light: '#ffffff' }
    })
      .then((dataUrl) => {
        repoQrDataUrl = dataUrl;
        updatePairing();
      })
      .catch(() => {
        repoQrDataUrl = '';
      });
  }

  render();
  focusElement(overlay.querySelector<HTMLElement>('[data-role="close"]'));
  return {
    destroy: () => {
      destroyed = true;
      window.removeEventListener('keydown', onNavigationKey);
      unsubscribe();
      unsubscribePending();
      unsubscribePayload();
      unsubscribeShield();
      // Leaving Settings closes the pairing window and revokes its token;
      // an authorized phone stays connected on the restricted filter.
      props.pairing.closePairingWindow();
      overlay.remove();
    },
    refresh: render
  };
}
