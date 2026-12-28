import { DEFAULT_NOSTR_RELAYS } from '../config/relays';
import { t } from '../i18n';

export interface PairingModalHandle {
  destroy: () => void;
}

function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function openPairingModal(onClose: () => void): PairingModalHandle {
  const code = generateSessionCode();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="glass-modal">
      <div class="glass-modal-header">
        <h2>${t('pairing.title')}</h2>
        <button type="button" class="player-back-btn" data-role="close">${t('pairing.close')}</button>
      </div>
      <p class="glass-modal-text">${t('pairing.subtitle')}</p>
      <div class="pairing-code-box">
        <span class="pairing-code-label">${t('pairing.session')}</span>
        <span class="pairing-code-value">${code}</span>
      </div>
      <p class="glass-modal-meta">${DEFAULT_NOSTR_RELAYS[0]}</p>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('[data-role="close"]')?.addEventListener('click', onClose);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) onClose();
  });

  return { destroy: () => overlay.remove() };
}
