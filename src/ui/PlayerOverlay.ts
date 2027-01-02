import type { LiveChannel } from '../core/iptvApi';
import { formatProgrammeTime, type Programme } from '../core/epg';
import { playHlsStream, type PlayerController } from '../player/hlsPlayer';
import { wasRecentlyChecked } from '../streams/streamGuard';
import { getLocale, t } from '../i18n';
import type { StreamRejection } from '../streams/streamGuard';
import { escapeHtml, setSafeHtml } from './html';
import { focusAndCenter, focusElement } from './focus';
import { openStreamLockScreen, type StreamLockHandle } from './StreamLockScreen';

export const PLAYER_HUD_INACTIVITY_MS = 3_000;
export const HARDWARE_ENHANCEMENT_MIN_CORES = 6;

export interface PlayerOverlayHandle {
  destroy: () => void;
  isLocked: () => boolean;
  isPaused: () => boolean;
  zap: (delta: number) => void;
}

type FullscreenCapable = HTMLElement & {
  requestFullscreen?: () => Promise<void>;
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

const ICON_BACK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>`;
const ICON_PLAY = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const ICON_PAUSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
const ICON_VOLUME_ON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const ICON_VOLUME_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

function padChannelNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function fullscreenElement(documentValue: Document): Element | null {
  return documentValue.fullscreenElement ?? (documentValue as FullscreenDocument).webkitFullscreenElement ?? null;
}

/** Open a lightweight native-video player with a D-Pad friendly zapping guide. */
export function openPlayerOverlay(
  initialChannel: LiveChannel,
  allChannels: LiveChannel[],
  onClose: () => void
): PlayerOverlayHandle {
  const foundIndex = allChannels.findIndex((channel) => channel.id === initialChannel.id);
  const channelList =
    foundIndex >= 0
      ? [...allChannels]
      : [initialChannel, ...allChannels.filter((channel) => channel.id !== initialChannel.id)];
  let currentIndex = foundIndex >= 0 ? foundIndex : 0;
  let lastArrowRepeatAt = 0;
  let miniGuideOpen = false;
  let zapBuffer = '';
  let zapTimer: number | null = null;
  let hudTimer: number | null = null;
  let toastTimer: number | null = null;
  let controller: PlayerController | null = null;
  let lockHandle: StreamLockHandle | null = null;
  let lockPending = false;
  let destroyed = false;
  let playbackRequest = 0;
  const programmes = new Map<string, Programme[]>();

  const overlay = document.createElement('div');
  overlay.className = 'player-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', initialChannel.name);
  if (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 0) >= HARDWARE_ENHANCEMENT_MIN_CORES) {
    overlay.setAttribute('data-hardware-enhancement', 'true');
  }
  setSafeHtml(overlay, `
    <video class="player-video" playsinline webkit-playsinline preload="auto" tabindex="0" aria-label="${escapeHtml(initialChannel.name)}"></video>
    <div class="player-top-bar player-hud">
      <button type="button" class="player-back-btn" data-role="back-btn">${ICON_BACK}<span>${t('player.back')}</span></button>
      <span class="player-ch-num" data-role="ch-num"></span>
      <span class="live-badge" data-role="live-badge">${t('hero.live')}</span>
      <span class="player-channel-title" data-role="ch-title"></span>
    </div>
    <div class="player-toast" data-role="toast" role="status" aria-live="polite" hidden></div>
    <div class="player-zap-osd player-hud" data-role="zap-osd" style="display:none;"></div>
    <div class="player-status" data-role="status">
      <span class="spinner" aria-hidden="true"></span>
      <span>${t('player.loading')}</span>
    </div>
    <div class="player-controls-bar player-hud" data-role="controls-bar">
      <div class="player-progress-row">
        <span class="player-time" data-role="time-current">0:00</span>
        <input type="range" class="player-seek" data-role="seek" min="0" max="100" value="100" step="0.1" aria-label="Progress" />
        <button type="button" class="player-live-pill" data-role="time-total">${t('player.goLive')}</button>
      </div>
      <div class="player-buttons-row">
        <div class="player-buttons-left">
          <button type="button" class="player-ctrl-btn" data-role="rewind-btn" aria-label="${t('player.rewind')}" title="${t('player.rewind')}">-10s</button>
          <button type="button" class="player-ctrl-btn player-ctrl-primary" data-role="play-pause-btn" aria-label="${t('player.pause')}" title="${t('player.pause')}">${ICON_PAUSE}</button>
          <button type="button" class="player-ctrl-btn" data-role="forward-btn" aria-label="${t('player.forward')}" title="${t('player.forward')}">+10s</button>
        </div>
        <div class="player-buttons-right">
          <button type="button" class="player-ctrl-btn" data-role="cc-btn" aria-label="${t('player.subtitles')}" title="${t('player.subtitles')}">CC</button>
          <button type="button" class="player-ctrl-btn player-ctrl-icon" data-role="mute-btn" aria-label="${t('player.mute')}" title="${t('player.mute')}">${ICON_VOLUME_ON}</button>
          <button type="button" class="player-ctrl-btn player-volume-btn" data-role="vol-down-btn" aria-label="${t('remote.volumeDown')}" title="${t('remote.volumeDown')}">-</button>
          <input type="range" class="player-volume-slider" data-role="volume-slider" min="0" max="1" step="0.05" value="1" aria-label="${t('android.volume')}" />
          <button type="button" class="player-ctrl-btn player-volume-btn" data-role="vol-up-btn" aria-label="${t('remote.volumeUp')}" title="${t('remote.volumeUp')}">+</button>
        </div>
      </div>
    </div>
    <div class="player-mini-guide player-hud" data-role="mini-guide" style="display:none;">
      <div class="mini-guide-track" data-role="mini-guide-track"></div>
      <div class="mini-guide-programme" data-role="mini-guide-programme"></div>
    </div>
  `);
  document.body.appendChild(overlay);

  const video = overlay.querySelector<HTMLVideoElement>('video')!;
  const statusEl = overlay.querySelector<HTMLElement>('[data-role="status"]')!;
  const chNumEl = overlay.querySelector<HTMLElement>('[data-role="ch-num"]')!;
  const chTitleEl = overlay.querySelector<HTMLElement>('[data-role="ch-title"]')!;
  const zapOsdEl = overlay.querySelector<HTMLElement>('[data-role="zap-osd"]')!;
  const miniGuideEl = overlay.querySelector<HTMLElement>('[data-role="mini-guide"]')!;
  const miniGuideTrack = overlay.querySelector<HTMLElement>('[data-role="mini-guide-track"]')!;
  const miniGuideProgramme = overlay.querySelector<HTMLElement>('[data-role="mini-guide-programme"]')!;
  const backBtn = overlay.querySelector<HTMLButtonElement>('[data-role="back-btn"]')!;
  const topBar = overlay.querySelector<HTMLElement>('.player-top-bar')!;
  const controlsBar = overlay.querySelector<HTMLElement>('[data-role="controls-bar"]')!;
  const timeCurrentEl = overlay.querySelector<HTMLElement>('[data-role="time-current"]')!;
  const timeTotalBtn = overlay.querySelector<HTMLButtonElement>('[data-role="time-total"]')!;
  const seekInput = overlay.querySelector<HTMLInputElement>('[data-role="seek"]')!;
  const rewindBtn = overlay.querySelector<HTMLButtonElement>('[data-role="rewind-btn"]')!;
  const playPauseBtn = overlay.querySelector<HTMLButtonElement>('[data-role="play-pause-btn"]')!;
  const forwardBtn = overlay.querySelector<HTMLButtonElement>('[data-role="forward-btn"]')!;
  const ccBtn = overlay.querySelector<HTMLButtonElement>('[data-role="cc-btn"]')!;
  const muteBtn = overlay.querySelector<HTMLButtonElement>('[data-role="mute-btn"]')!;
  const volDownBtn = overlay.querySelector<HTMLButtonElement>('[data-role="vol-down-btn"]')!;
  const volUpBtn = overlay.querySelector<HTMLButtonElement>('[data-role="vol-up-btn"]')!;
  const volumeSlider = overlay.querySelector<HTMLInputElement>('[data-role="volume-slider"]')!;
  const liveBadgeEl = overlay.querySelector<HTMLElement>('[data-role="live-badge"]')!;
  const toastEl = overlay.querySelector<HTMLElement>('[data-role="toast"]')!;
  let subtitlesEnabled = false;

  const VOLUME_KEY = 'fytv_volume_v1';
  const loadSavedVolume = (): number => {
    try {
      const raw = localStorage.getItem(VOLUME_KEY);
      const parsed = raw === null ? 1 : Number(raw);
      return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 1;
    } catch {
      return 1;
    }
  };
  const saveVolume = (value: number): void => {
    try {
      localStorage.setItem(VOLUME_KEY, String(Math.max(0, Math.min(1, value))));
    } catch {
      // Ignore storage restrictions.
    }
  };
  video.volume = loadSavedVolume();

  const showToast = (message: string): void => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, 2_200);
  };

  const isBusy = (): boolean => destroyed || lockPending || lockHandle !== null;

  const setHudVisible = (visible: boolean): void => {
    overlay.classList.toggle('hud-hidden', !visible);
    backBtn.tabIndex = visible ? 0 : -1;
    topBar.setAttribute('aria-hidden', String(!visible));
    controlsBar.setAttribute('aria-hidden', String(!visible || miniGuideOpen));
    controlsBar.style.display = miniGuideOpen ? 'none' : '';
    video.style.paddingBottom = subtitlesEnabled && visible && !miniGuideOpen ? '104px' : '0px';
    if (!visible && (topBar.contains(document.activeElement) || controlsBar.contains(document.activeElement))) {
      focusElement(video);
    }
  };

  const getSeekBounds = (): { start: number; end: number; isLive: boolean } | null => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      return { start: 0, end: video.duration, isLive: false };
    }
    if (video.seekable && video.seekable.length > 0) {
      const idx = video.seekable.length - 1;
      const start = video.seekable.start(idx);
      const end = video.seekable.end(idx);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        return { start, end, isLive: true };
      }
    }
    return null;
  };

  const updateControlsState = (): void => {
    const paused = video.paused;
    setSafeHtml(playPauseBtn, paused ? ICON_PLAY : ICON_PAUSE);
    playPauseBtn.setAttribute('aria-label', paused ? t('player.play') : t('player.pause'));
    playPauseBtn.title = paused ? t('player.play') : t('player.pause');

    const muted = video.muted || video.volume === 0;
    setSafeHtml(muteBtn, muted ? ICON_VOLUME_OFF : ICON_VOLUME_ON);
    muteBtn.setAttribute('aria-label', muted ? t('player.unmute') : t('player.mute'));
    muteBtn.title = muted ? t('player.unmute') : t('player.mute');
    volumeSlider.value = muted ? '0' : String(video.volume);

    const hasTracks = Boolean(video.textTracks && video.textTracks.length > 0);
    ccBtn.classList.toggle('is-disabled', !hasTracks);
    ccBtn.classList.toggle('active', hasTracks && subtitlesEnabled);
    ccBtn.setAttribute('aria-pressed', String(hasTracks && subtitlesEnabled));
    ccBtn.title = hasTracks ? t('player.subtitles') : t('player.subtitlesUnavailable');

    const bounds = getSeekBounds();
    const progressRow = controlsBar.querySelector<HTMLElement>('.player-progress-row');
    // Live TV streams expose a small rolling HLS window (often 30s) as duration,
    // which creates a misleading "0:09 / 0:30" VOD progress bar. Keep the live
    // player bar clean by hiding the timeline on rolling windows under 15 minutes.
    const isRealVod = Boolean(bounds && !bounds.isLive && bounds.end >= 900);
    if (progressRow) progressRow.hidden = !isRealVod;
    const canSeek = Boolean(bounds && bounds.end - bounds.start > 2);
    rewindBtn.hidden = !canSeek;
    forwardBtn.hidden = !canSeek;
    if (bounds && isRealVod) {
      const clamped = Math.max(bounds.start, Math.min(bounds.end, video.currentTime));
      const span = Math.max(0.1, bounds.end - bounds.start);
      seekInput.min = '0';
      seekInput.max = String(span);
      seekInput.value = String(clamped - bounds.start);
      timeCurrentEl.textContent = formatSeconds(clamped);
      timeTotalBtn.textContent = formatSeconds(bounds.end);
      timeTotalBtn.classList.add('is-duration');
      timeTotalBtn.classList.remove('is-behind');
      liveBadgeEl.classList.remove('is-behind');
    } else {
      const behind = bounds ? Math.max(0, bounds.end - video.currentTime) : 0;
      liveBadgeEl.classList.toggle('is-behind', video.paused || behind > 5);
    }
  };

  const togglePlayPause = (): void => {
    if (video.paused) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
    updateControlsState();
    revealHud();
  };

  const seekBy = (deltaSeconds: number): void => {
    const bounds = getSeekBounds();
    if (!bounds) {
      revealHud();
      return;
    }
    video.currentTime = Math.max(bounds.start, Math.min(bounds.end, video.currentTime + deltaSeconds));
    updateControlsState();
    revealHud();
  };

  const toggleSubtitles = (): void => {
    if (!video.textTracks || video.textTracks.length === 0) {
      showToast(t('player.subtitlesUnavailable'));
      revealHud();
      return;
    }
    subtitlesEnabled = !subtitlesEnabled;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      video.textTracks[i].mode = subtitlesEnabled && i === 0 ? 'showing' : 'hidden';
    }
    video.style.paddingBottom = subtitlesEnabled && !miniGuideOpen ? '104px' : '0px';
    showToast(subtitlesEnabled ? `${t('player.subtitles')}: ON` : `${t('player.subtitles')}: OFF`);
    updateControlsState();
    revealHud();
  };

  const toggleMute = (): void => {
    video.muted = !video.muted;
    updateControlsState();
    revealHud();
  };

  const scheduleHudHide = (): void => {
    if (hudTimer !== null) window.clearTimeout(hudTimer);
    hudTimer = null;
    if (isBusy() || miniGuideOpen || video.paused) return;
    hudTimer = window.setTimeout(() => {
      hudTimer = null;
      if (isBusy() || miniGuideOpen || video.paused) return;
      setHudVisible(false);
    }, PLAYER_HUD_INACTIVITY_MS);
  };

  const revealHud = (): void => {
    if (isBusy()) return;
    setHudVisible(true);
    scheduleHudHide();
  };

  const exitPlayerFullscreen = (): Promise<void> => {
    const fullscreen = fullscreenElement(document);
    if (!fullscreen || (fullscreen !== overlay && !overlay.contains(fullscreen))) {
      return Promise.resolve();
    }
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        return document.exitFullscreen().catch(() => undefined);
      }
      const webkitExit = (document as FullscreenDocument).webkitExitFullscreen;
      if (webkitExit) return Promise.resolve(webkitExit.call(document)).catch(() => undefined);
    } catch {
      // Fullscreen is optional; the fixed overlay remains a full-screen fallback.
    }
    return Promise.resolve();
  };

  const requestPlayerFullscreen = (): void => {
    const candidate = overlay as FullscreenCapable;
    try {
      let request: Promise<void> | void | undefined;
      if (typeof candidate.requestFullscreen === 'function') {
        request = candidate.requestFullscreen.call(overlay);
      } else if (typeof candidate.webkitRequestFullscreen === 'function') {
        request = candidate.webkitRequestFullscreen.call(overlay);
      } else {
        return;
      }
      if (request) void request.catch(() => undefined);
    } catch {
      // Fullscreen is optional; the fixed overlay remains a full-screen fallback.
    }
  };

  const showLock = (rejection: StreamRejection): void => {
    if (destroyed || lockHandle) return;
    lockPending = false;
    miniGuideOpen = false;
    miniGuideEl.style.display = 'none';
    statusEl.style.display = 'none';
    setHudVisible(false);
    overlay.classList.add('playback-replaced');
    lockHandle = openStreamLockScreen(rejection, () => {
      lockHandle?.destroy();
      lockHandle = null;
      overlay.classList.remove('playback-replaced');
      onClose();
    });
  };

  const rejectPlayback = (rejection: StreamRejection): void => {
    if (isBusy()) return;
    playbackRequest += 1;
    controller?.destroy();
    controller = null;
    lockPending = true;
    // A lock appended to body must not remain outside a fullscreen element.
    if (fullscreenElement(document)) {
      void exitPlayerFullscreen().finally(() => showLock(rejection));
    } else {
      showLock(rejection);
    }
  };

  const programmeSummary = (channel: LiveChannel): string => {
    const items = programmes.get(channel.id) ?? [];
    if (items.length === 0) return '';
    const current = items[0];
    const next = items[1];
    const time = formatProgrammeTime(current, getLocale());
    return `${time ? `${time} · ` : ''}${current.title}${next ? ` / ${next.title}` : ''}`;
  };

  const renderMiniGuide = (focusActive = false): void => {
    const focusedIndex = Number(
      (document.activeElement as HTMLElement | null)?.getAttribute('data-idx') ?? -1
    );
    miniGuideEl.style.display = miniGuideOpen ? 'block' : 'none';
    if (!miniGuideOpen) return;
    setSafeHtml(miniGuideTrack, channelList
      .map((channel, index) => {
        const summary = programmeSummary(channel);
        return `
          <button type="button" class="mini-guide-item ${index === currentIndex ? 'active' : ''}" data-idx="${index}">
            <span class="mini-guide-num">${padChannelNumber(index)}</span>
            <span class="mini-guide-name">${escapeHtml(channel.name)}${summary ? `<small>${escapeHtml(summary)}</small>` : ''}</span>
          </button>
        `;
      })
      .join(''));
    const currentSummary = programmeSummary(channelList[currentIndex]);
    miniGuideProgramme.textContent = currentSummary || t('epg.noData');
    miniGuideTrack.querySelectorAll<HTMLButtonElement>('.mini-guide-item').forEach((button) => {
      button.addEventListener('click', () => tuneTo(Number(button.dataset.idx)));
    });
    const active = miniGuideTrack.querySelector<HTMLButtonElement>('.mini-guide-item.active');
    if (focusActive) {
      focusAndCenter(active);
    } else if (focusedIndex >= 0) {
      focusElement(miniGuideTrack.querySelector<HTMLButtonElement>(`.mini-guide-item[data-idx="${focusedIndex}"]`));
    } else {
      scrollActiveIntoView(active);
    }
  };

  const scrollActiveIntoView = (active: HTMLButtonElement | null): void => {
    if (!active) return;
    try {
      active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    } catch {
      try {
        active.scrollIntoView();
      } catch {
        // Ignore unsupported scrolling on embedded TV browsers.
      }
    }
  };

  const closeMiniGuide = (): void => {
    miniGuideOpen = false;
    controlsBar.style.display = '';
    renderMiniGuide();
    revealHud();
    focusElement(video);
  };

  const tuneTo = (index: number): void => {
    if (isBusy() || channelList.length === 0) return;
    currentIndex = (index + channelList.length) % channelList.length;
    const channel = channelList[currentIndex];
    const request = ++playbackRequest;
    overlay.setAttribute('aria-label', channel.name);
    video.setAttribute('aria-label', channel.name);
    chNumEl.textContent = padChannelNumber(currentIndex);
    chTitleEl.textContent = channel.name;
    setSafeHtml(statusEl, `<span class="spinner" aria-hidden="true"></span><span>${t('player.loading')}</span>`);
    statusEl.style.display = 'flex';
    controller?.destroy();
    controller = playHlsStream(
      video,
      channel.streamUrl,
      {
        skipPreflight: wasRecentlyChecked(channel.streamUrl),
        onReady: () => {
          if (destroyed || request !== playbackRequest || lockPending || lockHandle) return;
          statusEl.style.display = 'none';
          scheduleHudHide();
        },
        onError: () => {
          if (destroyed || request !== playbackRequest || lockPending || lockHandle) return;
          setSafeHtml(statusEl, `<span>${t('player.error')}</span>`);
          statusEl.style.display = 'flex';
          revealHud();
        },
        onReject: (rejection) => {
          if (destroyed || request !== playbackRequest) return;
          rejectPlayback(rejection);
        }
      },
      channel
    );
    if (miniGuideOpen) renderMiniGuide();
  };

  const zap = (delta: number): void => {
    if (channelList.length === 0) return;
    tuneTo(currentIndex + delta);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isBusy()) return;
    revealHud();
    if (
      event.key === 'ChannelUp' ||
      event.key === 'ChannelDown' ||
      event.keyCode === 427 ||
      event.keyCode === 428
    ) {
      event.preventDefault();
      zap(event.key === 'ChannelUp' || event.keyCode === 427 ? 1 : -1);
      return;
    }
    if (event.key >= '0' && event.key <= '9') {
      event.preventDefault();
      zapBuffer += event.key;
      zapOsdEl.textContent = zapBuffer;
      zapOsdEl.style.display = 'block';
      if (zapTimer !== null) window.clearTimeout(zapTimer);
      zapTimer = window.setTimeout(() => {
        const target = Number.parseInt(zapBuffer, 10) - 1;
        zapBuffer = '';
        zapOsdEl.style.display = 'none';
        if (!Number.isNaN(target) && target >= 0 && target < channelList.length) tuneTo(target);
      }, 950);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (event.repeat) {
        const now = Date.now();
        if (now - lastArrowRepeatAt < 260) return;
        lastArrowRepeatAt = now;
      } else {
        lastArrowRepeatAt = Date.now();
      }
    }

    if (event.key === ' ' || event.key === 'MediaPlayPause' || event.key === 'MediaPlay' || event.key === 'MediaPause') {
      event.preventDefault();
      togglePlayPause();
      return;
    }

    if (event.key === 'Enter' && event.keyCode !== 0) {
      const target = event.target as HTMLElement | null;
      if (!target || target.tagName !== 'BUTTON') {
        event.preventDefault();
        togglePlayPause();
        return;
      }
    }

    if (miniGuideOpen) {
      const items = Array.from(miniGuideTrack.querySelectorAll<HTMLButtonElement>('.mini-guide-item'));
      if (items.length > 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        const idx = items.indexOf(document.activeElement as HTMLButtonElement);
        const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(items.length - 1, idx + delta));
        focusElement(items[nextIdx]);
        items[nextIdx].scrollIntoView({ block: 'nearest', inline: 'center' });
        return;
      }
    }

    const activeEl = document.activeElement as HTMLElement | null;
    const inControls = Boolean(activeEl && (controlsBar.contains(activeEl) || topBar.contains(activeEl)));
    if (inControls && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const barButtons = [
        backBtn,
        ...Array.from(controlsBar.querySelectorAll<HTMLButtonElement>('button'))
      ].filter((btn) => !btn.hidden && btn.style.display !== 'none' && btn.tabIndex >= 0);
      const idx = barButtons.indexOf(activeEl as HTMLButtonElement);
      if (idx >= 0) {
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = Math.max(0, Math.min(barButtons.length - 1, idx + delta));
        focusElement(barButtons[nextIdx]);
        return;
      }
    }
    if (inControls && event.key === 'ArrowDown' && topBar.contains(activeEl)) {
      focusElement(playPauseBtn);
      return;
    }
    if (inControls && event.key === 'ArrowUp' && controlsBar.contains(activeEl)) {
      focusElement(backBtn);
      return;
    }
    if (!inControls && event.key === 'ArrowDown' && !overlay.classList.contains('hud-hidden')) {
      focusElement(playPauseBtn);
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      seekBy(event.key === 'ArrowRight' ? 10 : -10);
      return;
    }

    if (event.key === 'ArrowUp') {
      tuneTo(currentIndex - 1);
      return;
    }

    if (event.key === 'ArrowDown') {
      tuneTo(currentIndex + 1);
      return;
    }

    if (event.key === 'Escape' || event.key === 'Backspace' || event.keyCode === 10009) {
      event.preventDefault();
      if (miniGuideOpen) closeMiniGuide();
      else onClose();
    }
  };

  backBtn.addEventListener('click', onClose);
  playPauseBtn.addEventListener('click', togglePlayPause);
  rewindBtn.addEventListener('click', () => seekBy(-10));
  forwardBtn.addEventListener('click', () => seekBy(10));
  ccBtn.addEventListener('click', toggleSubtitles);
  muteBtn.addEventListener('click', toggleMute);
  volDownBtn.addEventListener('click', () => {
    const nextVol = Math.max(0, Math.round((video.volume - 0.1) * 100) / 100);
    video.volume = nextVol;
    video.muted = nextVol === 0;
    saveVolume(nextVol);
    updateControlsState();
    revealHud();
  });
  volUpBtn.addEventListener('click', () => {
    const nextVol = Math.min(1, Math.round((video.volume + 0.1) * 100) / 100);
    video.volume = nextVol;
    video.muted = false;
    saveVolume(nextVol);
    updateControlsState();
    revealHud();
  });
  volumeSlider.addEventListener('input', () => {
    const nextVol = Number(volumeSlider.value);
    if (Number.isFinite(nextVol)) {
      const clamped = Math.max(0, Math.min(1, nextVol));
      video.volume = clamped;
      video.muted = clamped === 0;
      saveVolume(clamped);
      updateControlsState();
      revealHud();
    }
  });
  timeTotalBtn.addEventListener('click', () => {
    const bounds = getSeekBounds();
    if (bounds && bounds.isLive) {
      video.currentTime = bounds.end;
      updateControlsState();
      revealHud();
    }
  });
  seekInput.addEventListener('input', () => {
    const bounds = getSeekBounds();
    if (!bounds) return;
    const offset = Number(seekInput.value);
    if (Number.isFinite(offset)) {
      video.currentTime = Math.max(bounds.start, Math.min(bounds.end, bounds.start + offset));
      updateControlsState();
      revealHud();
    }
  });
  overlay.addEventListener('pointerdown', revealHud);
  overlay.addEventListener('pointermove', revealHud);
  overlay.addEventListener('mousemove', revealHud);
  video.addEventListener('play', () => {
    updateControlsState();
    scheduleHudHide();
  });
  video.addEventListener('pause', () => {
    updateControlsState();
    setHudVisible(true);
    if (hudTimer !== null) {
      window.clearTimeout(hudTimer);
      hudTimer = null;
    }
  });
  video.addEventListener('timeupdate', updateControlsState);
  video.addEventListener('volumechange', updateControlsState);
  video.addEventListener('loadedmetadata', updateControlsState);
  window.addEventListener('keydown', onKeyDown);
  updateControlsState();
  video.setAttribute('tabindex', '-1');
  focusElement(video);
  scheduleHudHide();
  requestPlayerFullscreen();
  tuneTo(currentIndex);

  return {
    zap,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      playbackRequest += 1;
      if (zapTimer !== null) window.clearTimeout(zapTimer);
      if (hudTimer !== null) window.clearTimeout(hudTimer);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown);
      lockHandle?.destroy();
      lockHandle = null;
      lockPending = false;
      controller?.destroy();
      controller = null;
      void exitPlayerFullscreen();
      overlay.remove();
    },
    isLocked: () => !destroyed && (lockPending || lockHandle !== null),
    isPaused: () => !destroyed && video.paused
  };
}
