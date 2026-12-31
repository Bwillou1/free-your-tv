import QRCode from 'qrcode';
import { t } from '../i18n';
import { dismissUpdateVersion, type UpdateInfo } from '../core/updateChecker';
import { escapeHtml, setSafeHtml } from './html';

export interface UpdateModalHandle {
  forced: boolean;
  destroy: () => void;
  navigate: (direction: 'left' | 'right' | 'up' | 'down') => void;
  select: () => void;
}

/**
 * Displays a liquid-glass update popup with a scannable QR code pointing to
 * the GitHub release page and an optional or mandatory reason notice.
 */
export function openUpdateModal(info: UpdateInfo, onDismiss: () => void): UpdateModalHandle {
  const overlay = document.createElement('div');
  overlay.className = 'glass-modal-overlay update-modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', info.forced ? t('update.requiredTitle') : t('update.availableTitle'));

  const reasonText = info.reason || (info.forced ? t('update.defaultRequiredReason') : t('update.defaultReason'));
  const badgeLabel = info.forced ? t('update.requiredBadge') : t('update.availableBadge');
  const titleLabel = info.forced ? t('update.requiredTitle') : t('update.availableTitle');

  setSafeHtml(
    overlay,
    `
    <div class="glass-modal update-modal">
      <div class="update-modal-layout">
        <div class="update-modal-body">
          <span class="update-badge ${info.forced ? 'is-forced' : ''}">${escapeHtml(badgeLabel)}</span>
          <h2 class="glass-modal-title">${escapeHtml(titleLabel)}</h2>
          <div class="update-version-row">
            <span class="update-version-pill">v${escapeHtml(info.currentVersion)}</span>
            <span class="update-version-arrow" aria-hidden="true">-&gt;</span>
            <span class="update-version-pill is-latest">v${escapeHtml(info.latestVersion)}</span>
          </div>
          <p class="update-reason">${escapeHtml(reasonText)}</p>
          <p class="update-scan-hint">${escapeHtml(t('update.scanHint'))}</p>
          <div class="update-actions">
            <button type="button" class="update-btn is-primary" data-role="update-open">
              ${escapeHtml(t('update.openRelease'))}
            </button>
            ${
              info.forced
                ? ''
                : `<button type="button" class="update-btn" data-role="update-later">${escapeHtml(t('update.later'))}</button>`
            }
          </div>
        </div>
        <div class="update-qr-card">
          <img class="update-qr-img" data-role="update-qr" alt="${escapeHtml(t('update.qrAlt'))}" />
          <span class="update-qr-caption">${escapeHtml(t('update.qrCaption'))}</span>
        </div>
      </div>
    </div>
    `
  );

  document.body.appendChild(overlay);

  const qrImg = overlay.querySelector<HTMLImageElement>('[data-role="update-qr"]');
  if (qrImg) {
    void QRCode.toDataURL(info.releaseUrl, {
      margin: 2,
      width: 240,
      color: {
        dark: '#09090b',
        light: '#ffffff'
      }
    })
      .then((dataUrl) => {
        if (qrImg.isConnected) qrImg.src = dataUrl;
      })
      .catch(() => {
        // Keep layout intact if QR rendering fails.
      });
  }

  const getButtons = (): HTMLButtonElement[] =>
    Array.from(overlay.querySelectorAll<HTMLButtonElement>('[data-role="update-open"], [data-role="update-later"]'));

  let focusIdx = 0;
  const syncFocus = (idx: number): void => {
    const buttons = getButtons();
    if (buttons.length === 0) return;
    focusIdx = Math.max(0, Math.min(buttons.length - 1, idx));
    buttons.forEach((btn, i) => btn.classList.toggle('is-focused', i === focusIdx));
    buttons[focusIdx].focus({ preventScroll: true });
  };

  const openBtn = overlay.querySelector<HTMLButtonElement>('[data-role="update-open"]');
  openBtn?.addEventListener('click', () => {
    const updater = (window as unknown as { AndroidUpdater?: { installUpdate?: (url: string) => boolean } }).AndroidUpdater;
    if (updater?.installUpdate && info.apkUrl) {
      const started = updater.installUpdate(info.apkUrl);
      if (started && openBtn) {
        openBtn.disabled = true;
        openBtn.textContent = `${t('update.openRelease')}...`;
        return;
      }
    }
    try {
      window.open(info.releaseUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // On TV shells where popups are blocked, the QR code handles navigation.
    }
  });

  const laterBtn = overlay.querySelector<HTMLButtonElement>('[data-role="update-later"]');
  laterBtn?.addEventListener('click', () => {
    if (info.forced) return;
    dismissUpdateVersion(info.latestVersion);
    onDismiss();
  });

  if (!info.forced) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        dismissUpdateVersion(info.latestVersion);
        onDismiss();
      }
    });
  }

  syncFocus(0);

  return {
    forced: info.forced,
    destroy: () => {
      overlay.remove();
    },
    navigate: (direction) => {
      if (direction === 'left' || direction === 'up') syncFocus(focusIdx - 1);
      else syncFocus(focusIdx + 1);
    },
    select: () => {
      const buttons = getButtons();
      buttons[focusIdx]?.click();
    }
  };
}
