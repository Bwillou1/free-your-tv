import { t } from '../i18n';
import type { StreamRejection } from '../streams/streamGuard';
import { focusElement } from './focus';
import { setSafeHtml } from './html';

export interface StreamLockHandle {
  destroy: () => void;
}

const MAX_Z_INDEX = '2147483647';

/**
 * A deliberate, non-dismissible playback lock. It never receives a stream URL,
 * and only its home button can release the player overlay.
 */
export function openStreamLockScreen(
  rejection: StreamRejection,
  onHome: () => void
): StreamLockHandle {
  const overlay = document.createElement('div');
  overlay.className = 'stream-lock-screen';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'stream-lock-title');
  overlay.setAttribute('aria-describedby', 'stream-lock-message');
  overlay.setAttribute('data-reason', rejection.reason);
  if (rejection.status) overlay.setAttribute('data-status', String(rejection.status));
  document.body.classList?.add('stream-lock-active');

  const message =
    rejection.reason === 'blocklist'
      ? t('player.blockedBlocklist')
      : rejection.reason === 'encrypted'
        ? t('player.blockedEncrypted')
        : rejection.reason === 'destination'
          ? t('player.blockedDestination')
          : rejection.reason === 'http'
            ? t('player.blockedHttp', { status: rejection.status ?? '?' })
            : t('player.blockedDrm');
  const homeLabel = t('player.backChannels');

  setSafeHtml(overlay, `
    <section class="stream-lock-card" aria-live="assertive">
      <span class="stream-lock-icon" aria-hidden="true">■</span>
      <h2 id="stream-lock-title">${t('player.lockTitle')}</h2>
      <p id="stream-lock-message">${message}</p>
      <p class="stream-lock-hint">${t('player.lockHint')}</p>
      <button type="button" class="stream-lock-home" data-role="lock-home">${homeLabel}</button>
    </section>
  `);
  document.body.appendChild(overlay);

  let destroyed = false;
  let restoring = false;

  const setStyle = (property: string, value: string): void => {
    if (overlay.style.getPropertyValue(property) !== value) {
      overlay.style.setProperty(property, value, 'important');
    }
  };

  const enforceVisibility = (): void => {
    if (destroyed || restoring) return;
    restoring = true;
    try {
      if (!overlay.isConnected) document.body.appendChild(overlay);
      if (overlay.className !== 'stream-lock-screen') overlay.className = 'stream-lock-screen';
      overlay.removeAttribute('hidden');
      overlay.removeAttribute('aria-hidden');
      setStyle('display', 'flex');
      setStyle('visibility', 'visible');
      setStyle('opacity', '1');
      setStyle('pointer-events', 'auto');
      setStyle('z-index', MAX_Z_INDEX);
      if (document.body.lastElementChild !== overlay) document.body.appendChild(overlay);
    } finally {
      restoring = false;
    }
  };

  // Watch the whole body because another overlay or a parent style change could
  // otherwise conceal the lock. Reapplying only changed values avoids a loop.
  const observer =
    typeof MutationObserver !== 'undefined' ? new MutationObserver(enforceVisibility) : null;
  observer?.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden']
  });
  enforceVisibility();

  const homeButton = overlay.querySelector<HTMLButtonElement>('[data-role="lock-home"]')!;
  homeButton.addEventListener('click', () => {
    if (destroyed) return;
    handle.destroy();
    onHome();
  });
  focusElement(homeButton);

  const handle: StreamLockHandle = {
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      observer?.disconnect();
      overlay.remove();
      document.body.classList?.remove('stream-lock-active');
    }
  };

  return handle;
}
