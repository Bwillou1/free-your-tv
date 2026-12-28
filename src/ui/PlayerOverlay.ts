import type { LiveChannel } from '../core/iptvApi';
import { playHlsStream, type PlayerController } from '../player/hlsPlayer';
import { t } from '../i18n';

export interface PlayerOverlayHandle {
  destroy: () => void;
}

function padChannelNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function openPlayerOverlay(
  initialChannel: LiveChannel,
  allChannels: LiveChannel[],
  onClose: () => void
): PlayerOverlayHandle {
  const channelList = allChannels.length > 0 ? allChannels : [initialChannel];
  let currentIndex = Math.max(
    0,
    channelList.findIndex((c) => c.id === initialChannel.id)
  );
  let miniGuideOpen = false;
  let zapBuffer = '';
  let zapTimer: number | null = null;
  let controller: PlayerController | null = null;

  const overlay = document.createElement('div');
  overlay.className = 'player-overlay';
  overlay.innerHTML = `
    <video class="player-video" playsinline controls></video>
    <div class="player-top-bar">
      <button type="button" class="player-back-btn" data-role="back-btn">← ${t('player.back')}</button>
      <span class="player-ch-num" data-role="ch-num"></span>
      <span class="live-badge">${t('hero.live')}</span>
      <span class="player-channel-title" data-role="ch-title"></span>
    </div>
    <div class="player-zap-osd" data-role="zap-osd" style="display:none;"></div>
    <div class="player-status" data-role="status">
      <span class="spinner" aria-hidden="true"></span>
      <span>${t('player.loading')}</span>
    </div>
    <div class="player-mini-guide" data-role="mini-guide" style="display:none;"></div>
  `;

  document.body.appendChild(overlay);

  const video = overlay.querySelector<HTMLVideoElement>('video')!;
  const statusEl = overlay.querySelector<HTMLElement>('[data-role="status"]')!;
  const chNumEl = overlay.querySelector<HTMLElement>('[data-role="ch-num"]')!;
  const chTitleEl = overlay.querySelector<HTMLElement>('[data-role="ch-title"]')!;
  const zapOsdEl = overlay.querySelector<HTMLElement>('[data-role="zap-osd"]')!;
  const miniGuideEl = overlay.querySelector<HTMLElement>('[data-role="mini-guide"]')!;
  const backBtn = overlay.querySelector<HTMLButtonElement>('[data-role="back-btn"]')!;

  const renderMiniGuide = () => {
    miniGuideEl.style.display = miniGuideOpen ? 'block' : 'none';
    if (!miniGuideOpen) return;

    miniGuideEl.innerHTML = `
      <div class="mini-guide-track">
        ${channelList
          .map(
            (ch, idx) => `
              <button
                type="button"
                class="mini-guide-item ${idx === currentIndex ? 'active' : ''}"
                data-idx="${idx}"
              >
                <span class="mini-guide-num">${padChannelNumber(idx)}</span>
                <span class="mini-guide-name">${ch.name}</span>
              </button>
            `
          )
          .join('')}
      </div>
    `;

    miniGuideEl.querySelectorAll<HTMLButtonElement>('.mini-guide-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        tuneTo(idx);
      });
    });

    miniGuideEl.querySelector('.mini-guide-item.active')?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest'
    });
  };

  const tuneTo = (index: number) => {
    if (channelList.length === 0) return;
    currentIndex = (index + channelList.length) % channelList.length;
    const ch = channelList[currentIndex];

    chNumEl.textContent = padChannelNumber(currentIndex);
    chTitleEl.textContent = ch.name;
    statusEl.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${t('player.loading')}</span>`;
    statusEl.style.display = 'flex';

    controller?.destroy();
    controller = playHlsStream(video, ch.streamUrl, {
      onReady: () => {
        statusEl.style.display = 'none';
      },
      onError: () => {
        statusEl.innerHTML = `<span>${t('player.error')}</span>`;
        statusEl.style.display = 'flex';
      }
    });

    if (miniGuideOpen) renderMiniGuide();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key >= '0' && event.key <= '9') {
      event.preventDefault();
      zapBuffer += event.key;
      zapOsdEl.textContent = zapBuffer;
      zapOsdEl.style.display = 'block';
      if (zapTimer) window.clearTimeout(zapTimer);
      zapTimer = window.setTimeout(() => {
        const target = parseInt(zapBuffer, 10) - 1;
        zapBuffer = '';
        zapOsdEl.style.display = 'none';
        if (!Number.isNaN(target) && target >= 0 && target < channelList.length) {
          tuneTo(target);
        }
      }, 900);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      tuneTo(currentIndex + 1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      tuneTo(currentIndex - 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (!miniGuideOpen) {
        miniGuideOpen = true;
        renderMiniGuide();
      } else {
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        tuneTo(currentIndex + delta);
      }
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      event.preventDefault();
      if (miniGuideOpen) {
        miniGuideOpen = false;
        renderMiniGuide();
      } else {
        onClose();
      }
    }
  };

  backBtn.addEventListener('click', onClose);
  window.addEventListener('keydown', onKeyDown);
  backBtn.focus();

  tuneTo(currentIndex);

  return {
    destroy: () => {
      if (zapTimer) window.clearTimeout(zapTimer);
      window.removeEventListener('keydown', onKeyDown);
      controller?.destroy();
      overlay.remove();
    }
  };
}
