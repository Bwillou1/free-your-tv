import { t } from '../i18n';
import { getRemoteUrl } from '../pwa/paths';

/**
 * On phone-sized screens (< 768px), render a lightweight OLED screen directing
 * the user to the Phone Remote and skip booting the heavy TV catalog/EPG UI.
 */
export function renderMobileGuardIfNeeded(root: HTMLElement): boolean {
  if (typeof window === 'undefined' || window.innerWidth >= 768) return false;

  const remoteHref = getRemoteUrl().toString();
  root.innerHTML = `
    <main class="mobile-notice-backdrop" role="main" aria-label="${t('mobileNotice.title')}">
      <section class="mobile-notice-card">
        <h1 class="mobile-notice-title">${t('mobileNotice.title')}</h1>
        <p class="mobile-notice-body">${t('mobileNotice.body')}</p>
        <div class="mobile-notice-actions">
          <a class="mobile-notice-primary" href="${remoteHref}">${t('mobileNotice.openRemote')}</a>
        </div>
      </section>
    </main>
  `;
  return true;
}
