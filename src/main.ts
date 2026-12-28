import './styles/tokens.css';
import './styles/tv.css';
import { getLocale, setLocale, type Locale } from './i18n';
import { getCandidateChannelsByRegion, type LiveChannel } from './core/iptvApi';
import { buildMegaCatalog, type CatalogRow } from './core/catalogBuilder';
import { getInstalledOrWebApps, launchApp, type LauncherApp } from './core/appProvider';
import { verifyActiveChannels } from './core/streamChecker';
import { loadSavedLocale, loadSavedRegion, saveLocale, saveRegion } from './core/storage';
import { attachDpad } from './core/dpad';
import { renderHeader } from './ui/Header';
import { renderChannelRibbon, type FeedStatus } from './ui/ChannelRibbon';
import { openLibraryModal, type DockItem, type LibraryModalHandle } from './ui/LibraryModal';
import { openPlayerOverlay, type PlayerOverlayHandle } from './ui/PlayerOverlay';
import { openPairingModal, type PairingModalHandle } from './ui/PairingModal';
import { openSettingsModal, type SettingsModalHandle } from './ui/SettingsModal';
import { playHlsStream, type PlayerController } from './player/hlsPlayer';

const savedLocale = loadSavedLocale();
if (savedLocale) {
  setLocale(savedLocale);
}

import { WALLPAPERS } from './config/wallpapers';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app root element');
}

root.innerHTML = `
  <main class="tv-shell">
    <div class="ambient-backdrop" id="ambient-backdrop" aria-hidden="true"></div>
    <video class="live-backdrop-video" id="live-backdrop-video" muted playsinline aria-hidden="true"></video>
    <div id="header-slot"></div>
    <div id="ribbon-slot"></div>
  </main>
`;

const backdrop = document.getElementById('ambient-backdrop')!;
const liveBackdropVideo = document.getElementById('live-backdrop-video') as HTMLVideoElement;
const headerSlot = document.getElementById('header-slot')!;
const ribbonSlot = document.getElementById('ribbon-slot')!;

let wallpaperIndex = 0;
let activeRegion = loadSavedRegion();
let apps: LauncherApp[] = [];
let channels: LiveChannel[] = [];
let focusedIndex = 0;
let status: FeedStatus = 'loading';
let activeAbort: AbortController | null = null;
let playerHandle: PlayerOverlayHandle | null = null;
let libraryHandle: LibraryModalHandle | null = null;
let pairingHandle: PairingModalHandle | null = null;
let settingsHandle: SettingsModalHandle | null = null;
let previewController: PlayerController | null = null;
let previewChannelId: string | null = null;
let previewTimer: number | null = null;

function clearLiveBackdrop(): void {
  if (previewTimer) {
    window.clearTimeout(previewTimer);
    previewTimer = null;
  }
  previewController?.destroy();
  previewController = null;
  previewChannelId = null;
  liveBackdropVideo.classList.remove('visible');
}

function updateLiveBackdrop(item: DockItem | undefined): void {
  if (playerHandle || libraryHandle || !item || item.kind !== 'channel') {
    clearLiveBackdrop();
    return;
  }
  if (previewChannelId === item.data.id) return;

  clearLiveBackdrop();
  previewChannelId = item.data.id;
  // Short debounce prevents flickering while rapidly scrolling across dock tiles.
  previewTimer = window.setTimeout(() => {
    previewController = playHlsStream(liveBackdropVideo, item.data.streamUrl, {
      onReady: () => {
        liveBackdropVideo.classList.add('visible');
      },
      onError: () => {
        liveBackdropVideo.classList.remove('visible');
      }
    });
  }, 450);
}

function getDockItems(): DockItem[] {
  return [
    ...apps.map((data): DockItem => ({ kind: 'app', data })),
    ...channels.map((data): DockItem => ({ kind: 'channel', data }))
  ];
}

function applyWallpaper(): void {
  backdrop.style.backgroundImage = `url('${WALLPAPERS[wallpaperIndex].url}')`;
}

function nextWallpaper(): void {
  wallpaperIndex = (wallpaperIndex + 1) % WALLPAPERS.length;
  applyWallpaper();
  render();
}

applyWallpaper();
window.setInterval(nextWallpaper, 5 * 60 * 1000);

window.setInterval(() => {
  const clockEl = document.querySelector<HTMLElement>('[data-role="clock"]');
  const dateEl = document.querySelector<HTMLElement>('[data-role="date"]');
  if (clockEl) {
    clockEl.textContent = new Date().toLocaleTimeString(getLocale(), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: getLocale() === 'en'
    });
  }
  if (dateEl) {
    dateEl.textContent = new Date()
      .toLocaleDateString(getLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
      .toUpperCase();
  }
}, 30 * 1000);

function render(): void {
  const items = getDockItems();
  if (focusedIndex >= items.length && items.length > 0) {
    focusedIndex = items.length - 1;
  }

  renderHeader(headerSlot, {
    wallpaperCaption: WALLPAPERS[wallpaperIndex].caption,
    onLocaleChange: (locale: Locale) => {
      setLocale(locale);
      saveLocale(locale);
      void loadRegionContent(activeRegion);
    },
    onOpenPairing: () => {
      if (pairingHandle) return;
      clearLiveBackdrop();
      pairingHandle = openPairingModal(() => {
        pairingHandle?.destroy();
        pairingHandle = null;
      });
    },
    onOpenSettings: () => {
      if (settingsHandle) return;
      clearLiveBackdrop();
      settingsHandle = openSettingsModal({
        activeRegion,
        onRegionChange: (code) => {
          activeRegion = code;
          saveRegion(code);
          void loadRegionContent(code);
        },
        onLocaleChange: (locale: Locale) => {
          setLocale(locale);
          saveLocale(locale);
          void loadRegionContent(activeRegion);
        },
        onOpenPairing: () => {
          pairingHandle = openPairingModal(() => {
            pairingHandle?.destroy();
            pairingHandle = null;
          });
        },
        onNextWallpaper: nextWallpaper,
        onOpenScreensaver: () => {
          // Placeholder for full-screen clock screensaver mode.
        },
        onClose: () => {
          settingsHandle?.destroy();
          settingsHandle = null;
        }
      });
    }
  });

  renderChannelRibbon(ribbonSlot, {
    items,
    focusedIndex,
    status,
    onFocusIndex: (idx) => {
      if (idx !== focusedIndex) {
        focusedIndex = idx;
        render();
      }
    },
    onSelect: activateItem,
    onRetry: () => void loadRegionContent(activeRegion)
  });

  updateLiveBackdrop(items[focusedIndex]);
}

function activateItem(item: DockItem): void {
  if (item.kind === 'app') {
    launchApp(item.data);
    return;
  }
  if (playerHandle) return;
  clearLiveBackdrop();
  playerHandle = openPlayerOverlay(item.data, channels, closePlayer);
}

function closePlayer(): void {
  if (!playerHandle) return;
  playerHandle.destroy();
  playerHandle = null;
}

function openLibrary(): void {
  if (libraryHandle || playerHandle) return;
  const fallbackRows: CatalogRow[] = [
    ...(apps.length > 0
      ? [{ id: 'apps' as const, titleKey: 'library.categories.apps', items: apps.map((data) => ({ kind: 'app' as const, data })) }]
      : []),
    ...(channels.length > 0
      ? [{ id: 'general' as const, titleKey: 'library.categories.general', items: channels.map((data) => ({ kind: 'channel' as const, data })) }]
      : [])
  ];
  const rowsPromise = buildMegaCatalog(apps, activeRegion, getLocale(), 30);
  libraryHandle = openLibraryModal(rowsPromise, fallbackRows, activateItem, closeLibrary);
}

function closeLibrary(): void {
  if (!libraryHandle) return;
  libraryHandle.destroy();
  libraryHandle = null;
}

async function loadRegionContent(regionCode: string): Promise<void> {
  activeAbort?.abort();
  const abort = new AbortController();
  activeAbort = abort;

  apps = getInstalledOrWebApps(regionCode);
  channels = [];
  focusedIndex = 0;
  status = 'loading';
  render();

  try {
    const candidates = await getCandidateChannelsByRegion(regionCode, getLocale(), 45);
    if (abort.signal.aborted) return;

    if (candidates.length === 0) {
      status = apps.length > 0 ? 'ready' : 'empty';
      render();
      return;
    }

    status = 'verifying';
    render();

    await verifyActiveChannels(candidates, {
      concurrency: 6,
      maxActive: 18,
      signal: abort.signal,
      onActive: (live) => {
        if (abort.signal.aborted) return;
        channels = [...channels, live];
        render();
      }
    });

    if (abort.signal.aborted) return;
    status = getDockItems().length > 0 ? 'ready' : 'empty';
    render();
  } catch {
    if (abort.signal.aborted) return;
    status = apps.length > 0 ? 'ready' : 'error';
    render();
  }
}

attachDpad({
  onLeft: () => {
    if (playerHandle || libraryHandle) return;
    const count = getDockItems().length;
    if (count === 0) return;
    focusedIndex = Math.max(0, focusedIndex - 1);
    render();
  },
  onRight: () => {
    if (playerHandle || libraryHandle) return;
    const count = getDockItems().length;
    if (count === 0) return;
    focusedIndex = Math.min(count - 1, focusedIndex + 1);
    render();
  },
  onDown: () => {
    if (playerHandle || libraryHandle) return;
    openLibrary();
  },
  onSelect: () => {
    if (playerHandle || libraryHandle) return;
    const selected = getDockItems()[focusedIndex];
    if (selected) activateItem(selected);
  },
  onBack: () => {
    if (playerHandle) {
      closePlayer();
    } else if (libraryHandle) {
      closeLibrary();
    } else if (pairingHandle) {
      pairingHandle.destroy();
      pairingHandle = null;
    } else if (settingsHandle) {
      settingsHandle.destroy();
      settingsHandle = null;
    }
  }
});

void loadRegionContent(activeRegion);
