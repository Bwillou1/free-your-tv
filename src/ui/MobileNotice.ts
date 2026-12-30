import { t } from '../i18n';
import { getRemoteUrl } from '../pwa/paths';

const MOBILE_NOTICE_DISMISSED_KEY = 'fytv_mobile_notice_dismissed';

/**
 * Show a non-blocking glass prompt on phone-sized screens (< 768px) inviting
 * the user to open the Phone Remote or continue to preview the TV interface.
 */
export function maybeShowMobileNotice(): void {
  if (typeof window === 'undefined' || window.innerWidth >= 768) return;
  try {
    if (sessionStorage.getItem(MOBILE_NOTICE_DISMISSED_KEY) === '1') return;
  } catch {
    // Ignore storage access errors.
  }
  if (document.querySelector('[data-role="mobile-notice-backdrop"]')) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'mobile-notice-backdrop';
  backdrop.dataset.role = 'mobile-notice-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', t('mobileNotice.title'));

  const remoteHref = getRemoteUrl().toString();
  backdrop.innerHTML = `
    <div class="mobile-notice-card">
      <h2 class="mobile-notice-title">${t('mobileNotice.title')}</h2>
      <p class="mobile-notice-body">${t('mobileNotice.body')}</p>
      <div class="mobile-notice-actions">
        <a class="mobile-notice-primary" href="${remoteHref}">${t('mobileNotice.openRemote')}</a>
        <button type="button" class="mobile-notice-secondary" data-role="mobile-notice-continue">${t('mobileNotice.continueTv')}</button>
      </div>
    </div>
  `;

  backdrop.querySelector('[data-role="mobile-notice-continue"]')?.addEventListener('click', () => {
    try {
      sessionStorage.setItem(MOBILE_NOTICE_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
    backdrop.remove();
  });

  document.body.appendChild(backdrop);
}
