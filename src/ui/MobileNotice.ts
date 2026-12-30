import { getBranding } from '../config/branding';
import { t } from '../i18n';
import { getRemoteUrl } from '../pwa/paths';

const TV_GUIDE_URL = 'https://bwillou1.github.io/free-your-tv/docs.html';

/**
 * On phone-sized screens (< 768px), render a lightweight OLED screen explaining
 * that the TV interface is not supported on phones, linking to the TV Remote
 * and official setup guide, and skipping the heavy TV catalog/EPG boot.
 */
export function renderMobileGuardIfNeeded(root: HTMLElement): boolean {
  if (typeof window === 'undefined' || window.innerWidth >= 768) return false;

  const remoteHref = getRemoteUrl().toString();
  const branding = getBranding();
  const guideLink = branding.official
    ? `<a class="mobile-notice-secondary" href="${TV_GUIDE_URL}" target="_blank" rel="noopener noreferrer">${t('mobileNotice.openGuide')}</a>`
    : '';

  root.innerHTML = `
    <main class="mobile-notice-backdrop" role="main" aria-label="${t('mobileNotice.title')}">
      <section class="mobile-notice-card">
        <h1 class="mobile-notice-title">${t('mobileNotice.title')}</h1>
        <p class="mobile-notice-body">${t('mobileNotice.body')}</p>
        <div class="mobile-notice-actions">
          <a class="mobile-notice-primary" href="${remoteHref}">${t('mobileNotice.openRemote')}</a>
          ${guideLink}
        </div>
      </section>
    </main>
  `;
  return true;
}
