import './styles/tokens.css';
import './styles/tv.css';
import './styles/enhancements.css';
import './styles/guide.css';
import { openSettingsPanel, type SettingsPanelHandle } from './components/settings/SettingsPanel';
import { DEMO_CHANNELS, isDemoMode } from './core/demoMode';
import { getLocale, setLocale } from './i18n';
import {
  getCandidateChannelsByRegion,
  type LiveChannel,
  type RegionHint
} from './core/iptvApi';
import { detectSmartRegion, type SmartRegion } from './core/geolocation';
import { buildMegaCatalog, type CatalogCategoryId, type CatalogRow } from './core/catalogBuilder';
import { getProgrammeSchedule, type Programme } from './core/epg';
import {
  getInstalledNativeApps,
  getWebTvShortcuts,
  launchApp,
  launchWebShortcut,
  type LauncherApp
} from './core/appProvider';
import { verifyActiveChannels } from './core/streamChecker';
import {
  applyPreferencesToDocument,
  loadPreferences,
  mergePreferences,
  savePreferences,
  type TvPreferencesPatch
} from './core/preferences';
import { clearAllLocalData, saveFavorites, saveLocale, saveRegion } from './core/storage';
import { attachDpad } from './core/dpad';
import { attachNumericZap } from './core/numericZap';
import { startReminderWatcher } from './core/reminders';
import { fetchRegionWeather } from './core/weather';
import { renderHeader } from './ui/Header';
import { focusChannelRibbon, renderChannelRibbon, type FeedStatus } from './ui/ChannelRibbon';
import { openLibraryModal, type DockItem, type LibraryModalHandle } from './ui/LibraryModal';
import { openTvGuideModal, type TvGuideModalHandle } from './ui/TvGuideModal';
import { openPlayerOverlay, type PlayerOverlayHandle } from './ui/PlayerOverlay';
import { openScreensaver, type ScreensaverHandle } from './ui/Screensaver';
import { focusEpgStrip, renderEpgStrip } from './ui/EpgStrip';
import { openStreamLockScreen, type StreamLockHandle } from './ui/StreamLockScreen';
import { openUpdateModal, type UpdateModalHandle } from './ui/UpdateModal';
import { renderMobileGuardIfNeeded } from './ui/MobileNotice';
import { checkForAppUpdate } from './core/updateChecker';
import { type PlayerController } from './player/hlsPlayer';
import { getActiveWallpapers } from './config/wallpapers';
import { subscribeRemoteGate } from './core/remoteGate';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import { handleTvSyncMessage } from './sync/TvCommandHandler';
import { isLiveChannel, type RemoteCommand, type SyncMessage } from './sync/protocol';
import { TvPairingController } from './sync/TvPairingController';
import { loadTvSyncState, saveTvSyncState, type TvSyncState } from './sync/state';
import { installEmeLockdown } from './streams/emeGuard';
import {
  getStreamRejection,
  getStreamGuardStatus,
  startStreamGuard,
  subscribeToStreamGuard,
  synchronizeBlocklist,
  streamGuard,
  type StreamRejection
} from './streams/streamGuard';

// Block browser EME key-system negotiation before any player initializes.
installEmeLockdown();

const initialTvState = loadTvSyncState();
let preferences = initialTvState?.settings ?? loadPreferences();

// Apply optional shareable launch parameters (?lang=fr&region=CA&category=news)
// and immediately strip them from the address bar so the URL stays clean.
let initialGuideCategory: string | null = null;
try {
  const launchParams = new URLSearchParams(window.location.search);
  let consumed = false;
  const urlLang = launchParams.get('lang')?.toLowerCase();
  if (urlLang && ['en', 'fr', 'es', 'de'].includes(urlLang)) {
    preferences = mergePreferences(preferences, { locale: urlLang as 'en' | 'fr' | 'es' | 'de' });
    saveLocale(preferences.locale);
    consumed = true;
  }
  const urlRegion = launchParams.get('region')?.toUpperCase();
  if (urlRegion && /^[A-Z]{2}$/.test(urlRegion)) {
    preferences = mergePreferences(preferences, { region: urlRegion });
    saveRegion(preferences.region);
    consumed = true;
  }
  const urlCategory = launchParams.get('category')?.toLowerCase();
  if (urlCategory && ['all', 'favorites', 'news', 'general', 'movies', 'docs', 'sports', 'music', 'kids', 'world'].includes(urlCategory)) {
    initialGuideCategory = urlCategory;
    consumed = true;
  }
  if (isDemoMode()) {
    preferences = mergePreferences(preferences, { locale: 'en', region: 'US' });
  }
  if (consumed) {
    savePreferences(preferences);
    window.history.replaceState({}, '', window.location.pathname);
  }
} catch {
  // Ignore URL API restrictions.
}

setLocale(preferences.locale);
applyPreferencesToDocument(preferences);

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');

if (!renderMobileGuardIfNeeded(root)) {

if (
  new URLSearchParams(window.location.search).get('platform') === 'androidtv' ||
  Boolean((window as unknown as { AndroidLauncher?: unknown }).AndroidLauncher)
) {
  document.documentElement.classList.add('platform-androidtv');
}

root.innerHTML = `
  <main class="tv-shell">
    <div class="ambient-backdrop" id="ambient-backdrop" aria-hidden="true"></div>
    <div class="tv-readability-shade" aria-hidden="true"></div>
    <video class="live-backdrop-video" id="live-backdrop-video" muted playsinline aria-hidden="true"></video>
    <div id="header-slot"></div>
    <div id="epg-slot" class="home-epg-slot" aria-live="polite"></div>
    <div id="ribbon-slot"></div>
  </main>
`;

const backdrop = document.getElementById('ambient-backdrop')!;
const liveBackdropVideo = document.getElementById('live-backdrop-video') as HTMLVideoElement;
const headerSlot = document.getElementById('header-slot')!;
const epgSlot = document.getElementById('epg-slot')!;
const ribbonSlot = document.getElementById('ribbon-slot')!;

let activeRegion = preferences.region;
let catalogRegion = preferences.region;
let regionHint: RegionHint | undefined;
let smartRegion: SmartRegion | null = null;
const PINNED_STORAGE_KEY = 'fytv_pinned_channels_v1';
function loadPinnedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}
function savePinnedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage restrictions.
  }
}

let pinnedIds = loadPinnedIds();
let apps: LauncherApp[] = [];
let channels: LiveChannel[] = [];
let focusedIndex = 0;
let status: FeedStatus = 'loading';
let activeAbort: AbortController | null = null;
let playerHandle: PlayerOverlayHandle | null = null;
let playerReturnTo: 'home' | 'guide' | 'library' = 'home';
let libraryHandle: LibraryModalHandle | null = null;
let guideHandle: TvGuideModalHandle | null = null;
let settingsHandle: SettingsPanelHandle | null = null;
let updateHandle: UpdateModalHandle | null = null;
let screensaverHandle: ScreensaverHandle | null = null;
let tvPairing: TvPairingController | null = null;
let previewController: PlayerController | null = null;
let previewTimer: number | null = null;
let previewLockHandle: StreamLockHandle | null = null;
let wallpaperTimer: number | null = null;
let tvPseudonym = initialTvState?.pseudonym ?? '';
let homeFocus: 'ribbon' | 'epg' | 'settings' = 'ribbon';
let epgChannelId: string | null = null;
let epgRequest = 0;
let epgLoading = false;
let epgLoaded = false;
let epgProgrammes: Programme[] = [];

function hasPlaybackLock(): boolean {
  return Boolean(playerHandle?.isLocked() || previewLockHandle);
}

function clearLiveBackdrop(): void {
  if (previewTimer) {
    window.clearTimeout(previewTimer);
    previewTimer = null;
  }
  previewController?.destroy();
  previewController = null;
  liveBackdropVideo.classList.remove('visible');
}

function showPreviewLock(rejection: StreamRejection): void {
  if (previewLockHandle) return;
  clearLiveBackdrop();
  previewLockHandle = openStreamLockScreen(rejection, () => {
    previewLockHandle?.destroy();
    previewLockHandle = null;
    focusedIndex = 0;
    render();
  });
}

function updateLiveBackdrop(_item: DockItem | undefined): void {
  // Keep the home screen calm with the full-bleed landscape wallpaper.
  // Video streams only load when the user actively opens a channel.
  clearLiveBackdrop();
}

/**
 * IPTV is the primary catalog. Native apps require a bridge, while web/TV
 * shortcuts are local metadata and remain available without pairing or Android.
 */
function sortChannelsWithPins(list: LiveChannel[]): LiveChannel[] {
  if (pinnedIds.size === 0) return list;
  const order = [...pinnedIds];
  return [...list].sort((a, b) => {
    const aIdx = order.indexOf(a.id);
    const bIdx = order.indexOf(b.id);
    if (aIdx >= 0 && bIdx >= 0) return aIdx - bIdx;
    if (aIdx >= 0) return -1;
    if (bIdx >= 0) return 1;
    return 0;
  });
}

function togglePinChannel(channelId: string): void {
  if (pinnedIds.has(channelId)) {
    pinnedIds.delete(channelId);
  } else {
    pinnedIds.add(channelId);
  }
  savePinnedIds(pinnedIds);
  channels = sortChannelsWithPins(channels);
  const nextIdx = channels.findIndex((c) => c.id === channelId);
  if (nextIdx >= 0) focusedIndex = nextIdx;
  render();
}

function getDockItems(): DockItem[] {
  // Wait for active live channels while loading so web shortcuts do not flash
  // in and then jump off-screen a couple of seconds later.
  if (channels.length === 0 && (status === 'loading' || status === 'verifying')) {
    return [];
  }
  if (isDemoMode()) {
    return sortChannelsWithPins(channels).map((data): DockItem => ({ kind: 'channel', data }));
  }
  return [
    ...sortChannelsWithPins(channels).map((data): DockItem => ({ kind: 'channel', data })),
    ...apps.map((data): DockItem => ({ kind: 'app', data })),
    ...getWebTvShortcuts(catalogRegion).map((data): DockItem => ({ kind: 'web', data }))
  ];
}

function hasApplicationContent(): boolean {
  if (isDemoMode()) return false;
  return apps.length > 0 || getWebTvShortcuts(catalogRegion).length > 0;
}

function updateRibbonFocus(index: number): void {
  const items = getDockItems();
  if (index < 0 || index >= items.length) return;
  focusedIndex = index;
  focusChannelRibbon(ribbonSlot, index);
  updateLiveBackdrop(items[index]);
  void updateHomeEpg(items[index]);
}

function openTvGuide(initialFilter?: string): void {
  if (hasPlaybackLock() || guideHandle || libraryHandle || playerHandle || settingsHandle || screensaverHandle) return;
  clearLiveBackdrop();
  guideHandle = openTvGuideModal({
    channels: sortChannelsWithPins(channels),
    allChannelsPromise: isDemoMode()
      ? Promise.resolve([...DEMO_CHANNELS])
      : getCandidateChannelsByRegion(catalogRegion, getLocale(), 350, regionHint),
    pinnedIds,
    onSelectChannel: (channel) => activateItem({ kind: 'channel', data: channel }, 'guide'),
    onOpenCatalog: () => openLibrary(),
    onClose: () => {
      guideHandle?.destroy();
      guideHandle = null;
      homeFocus = 'ribbon';
      render();
    }
  });
  if (initialFilter) {
    window.setTimeout(() => {
      const btn = document.querySelector<HTMLButtonElement>(
        `.tvguide-filter-btn[data-filter="${initialFilter}"]`
      );
      btn?.click();
    }, 50);
  }
}

function bindEpgHandlers(): void {
  epgSlot.querySelector('[data-role="epg-open"]')?.addEventListener('click', () => {
    homeFocus = 'ribbon';
    openTvGuide();
  });
  epgSlot.querySelector('[data-role="epg-card"]')?.addEventListener('focus', () => {
    homeFocus = 'epg';
    clearLiveBackdrop();
  });
}

async function updateHomeEpg(item: DockItem | undefined): Promise<void> {
  const channel = item?.kind === 'channel' ? item.data : undefined;
  const nextId = channel?.id ?? null;
  if (nextId !== epgChannelId) {
    epgChannelId = nextId;
    epgRequest += 1;
    epgProgrammes = [];
    epgLoaded = false;
    epgLoading = false;
  }
  const shouldLoad = Boolean(channel && !epgLoaded && !epgLoading);
  renderEpgStrip(epgSlot, channel, epgProgrammes, homeFocus === 'epg', Boolean(channel && !epgLoaded));
  bindEpgHandlers();
  if (!shouldLoad || !channel) return;
  epgLoading = true;
  const request = epgRequest;
  try {
    const programmes = await getProgrammeSchedule(channel);
    if (request !== epgRequest) return;
    epgProgrammes = programmes;
    epgLoaded = true;
  } catch {
    if (request !== epgRequest) return;
    epgProgrammes = [];
    epgLoaded = true;
  } finally {
    if (request === epgRequest) {
      epgLoading = false;
      renderEpgStrip(epgSlot, channel, epgProgrammes, homeFocus === 'epg', false);
      bindEpgHandlers();
    }
  }
}

function applyWallpaper(): void {
  const list = getActiveWallpapers();
  const entry = list[preferences.wallpaperIndex % list.length];
  if (entry) {
    backdrop.style.backgroundImage = `url('${entry.url}')`;
  }
}

function restartWallpaperTimer(): void {
  if (wallpaperTimer !== null) window.clearInterval(wallpaperTimer);
  wallpaperTimer = null;
  const minutes = preferences.wallpaperIntervalMinutes;
  if (minutes > 0) {
    wallpaperTimer = window.setInterval(() => {
      const list = getActiveWallpapers();
      changePreferences({
        wallpaperIndex: (preferences.wallpaperIndex + 1) % list.length
      });
    }, minutes * 60 * 1000);
  }
}

function changePreferences(patch: TvPreferencesPatch): void {
  const previousRegion = preferences.region;
  const previousLocale = preferences.locale;
  if (patch.region !== undefined) {
    regionHint = undefined;
    smartRegion = null;
  }
  const next = mergePreferences(preferences, patch);
  preferences = next;
  activeRegion = next.region;
  if (patch.region !== undefined) catalogRegion = next.region;
  setLocale(next.locale);
  saveLocale(next.locale);
  saveRegion(next.region);
  savePreferences(next);
  applyPreferencesToDocument(next);
  applyWallpaper();
  restartWallpaperTimer();

  if (tvPairing) {
    tvPairing.setLocalState({ settings: next });
  } else {
    const current = loadTvSyncState();
    saveTvSyncState({
      channels,
      pseudonym: tvPseudonym,
      settings: next,
      updatedAt: Math.max(Date.now(), (current?.updatedAt ?? 0) + 1)
    });
  }
  render();
  settingsHandle?.refresh();
  if (previousRegion !== next.region || previousLocale !== next.locale) {
    void loadRegionContent(regionHint?.country ?? next.region);
  }
}

applyWallpaper();
restartWallpaperTimer();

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

let weatherText = '';

async function refreshWeather(regionCode: string): Promise<void> {
  const snap = await fetchRegionWeather(regionCode);
  if (!snap) return;
  const next = `${snap.temperatureC}°C`;
  if (next === weatherText) return;
  weatherText = next;
  const existing = headerSlot.querySelector<HTMLElement>('[data-role="weather"]');
  if (existing) {
    existing.textContent = weatherText;
  } else {
    renderHeader(headerSlot, {
      wallpaperCaption: getActiveWallpapers()[preferences.wallpaperIndex % getActiveWallpapers().length]?.caption ?? '',
      weatherText,
      onOpenSettings: openSettings
    });
  }
}

function showReminderToast(channelId: string, channelName: string, title: string): void {
  const toastId = 'fytv-reminder-toast';
  document.getElementById(toastId)?.remove();
  const el = document.createElement('button');
  el.type = 'button';
  el.id = toastId;
  el.style.cssText = [
    'position:fixed',
    'bottom:32px',
    'right:32px',
    'z-index:950',
    'padding:14px 18px',
    'border-radius:10px',
    'border:1px solid rgba(255,255,255,0.18)',
    'background:rgba(9,9,11,0.92)',
    'backdrop-filter:blur(16px)',
    'color:#f4f4f5',
    'text-align:left',
    'cursor:pointer',
    'font-family:inherit'
  ].join(';');
  el.textContent = `Starting soon: ${title} (${channelName})`;
  el.addEventListener('click', () => {
    const match = getDockItems().find((i) => i.kind === 'channel' && i.data.id === channelId);
    if (match) activateItem(match);
    el.remove();
  });
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 15_000);
}

function render(): void {
  const items = getDockItems();
  if (items.length === 0) focusedIndex = 0;
  if (focusedIndex >= items.length) focusedIndex = Math.max(0, items.length - 1);

  renderHeader(headerSlot, {
    wallpaperCaption: getActiveWallpapers()[preferences.wallpaperIndex % getActiveWallpapers().length]?.caption ?? '',
    weatherText,
    onOpenSettings: openSettings
  });
  epgSlot.dataset.region = smartRegion?.source ?? 'user';
  epgSlot.dataset.vpn = String(smartRegion?.vpnDetected ?? false);

  renderChannelRibbon(ribbonSlot, {
    items,
    focusedIndex,
    status,
    pinnedIds,
    onTogglePin: togglePinChannel,
    onFocusIndex: (idx) => {
      if (idx !== focusedIndex) updateRibbonFocus(idx);
    },
    onSelect: activateItem,
    onRetry: () => void loadRegionContent(catalogRegion)
  });

  updateLiveBackdrop(items[focusedIndex]);
  void updateHomeEpg(items[focusedIndex]);
}

function activateItem(item: DockItem, returnTo: 'home' | 'guide' | 'library' = 'home'): void {
  if (hasPlaybackLock()) return;
  homeFocus = 'ribbon';
  if (item.kind === 'app') {
    launchApp(item.data);
    return;
  }
  if (item.kind === 'web') {
    launchWebShortcut(item.data);
    return;
  }
  if (playerHandle) return;
  clearLiveBackdrop();
  playerReturnTo = returnTo;
  const dockIdx = channels.findIndex((channel) => channel.id === item.data.id);
  if (dockIdx >= 0) focusedIndex = dockIdx;
  const playbackList = dockIdx >= 0 ? channels : [item.data, ...channels];
  playerHandle = openPlayerOverlay(item.data, playbackList, closePlayer);
}

function closePlayer(): void {
  if (!playerHandle || playerHandle.isLocked()) return;
  const target = playerReturnTo;
  playerReturnTo = 'home';
  playerHandle.destroy();
  playerHandle = null;
  render();
  if (target === 'guide') openTvGuide();
  else if (target === 'library') openLibrary();
}

function openLibrary(
  initialQuery = '',
  initialFilter: 'all' | CatalogCategoryId = 'all'
): void {
  if (hasPlaybackLock() || libraryHandle || playerHandle || settingsHandle || screensaverHandle) return;
  const fallbackRows: CatalogRow[] = [
    ...(channels.length > 0
      ? [{ id: 'general' as const, titleKey: 'library.categories.general', items: channels.map((data) => ({ kind: 'channel' as const, data })) }]
      : []),
    ...(apps.length > 0
      ? [{ id: 'apps' as const, titleKey: 'library.categories.apps', items: apps.map((data) => ({ kind: 'app' as const, data })) }]
      : []),
    ...(() => {
      const shortcuts = isDemoMode() ? [] : getWebTvShortcuts(catalogRegion);
      return shortcuts.length > 0
        ? [{ id: 'shortcuts' as const, titleKey: 'library.categories.shortcuts', items: shortcuts.map((data) => ({ kind: 'web' as const, data })) }]
        : [];
    })()
  ];
  const rowsPromise = buildMegaCatalog(
    isDemoMode() ? [] : apps,
    catalogRegion,
    getLocale(),
    30,
    isDemoMode() ? [] : getWebTvShortcuts(catalogRegion)
  ).then((built) => {
    if (channels.length === 0) return built;
    const presentIds = new Set<string>();
    for (const row of built) {
      for (const item of row.items) {
        if (item.kind === 'channel') presentIds.add(item.data.id);
      }
    }
    const missing = channels
      .filter((ch) => !presentIds.has(ch.id))
      .map((data) => ({ kind: 'channel' as const, data }));
    if (missing.length === 0) return built;
    const generalRow = built.find((row) => row.id === 'general');
    if (generalRow) {
      generalRow.items = [...missing, ...generalRow.items];
      return built;
    }
    return [{ id: 'general' as const, titleKey: 'library.categories.general', items: missing }, ...built];
  });
  libraryHandle = openLibraryModal(
    rowsPromise,
    fallbackRows,
    (item) => activateItem(item, 'library'),
    closeLibrary,
    initialQuery,
    initialFilter
  );
}

function closeLibrary(): void {
  if (!libraryHandle) return;
  libraryHandle.destroy();
  libraryHandle = null;
  homeFocus = 'ribbon';
  render();
}

function searchFromRemote(query: string): void {
  if (hasPlaybackLock()) return;
  closePlayer();
  if (guideHandle) {
    guideHandle.destroy();
    guideHandle = null;
  }
  closeLibrary();
  if (settingsHandle) {
    settingsHandle.destroy();
    settingsHandle = null;
  }
  if (screensaverHandle) {
    screensaverHandle.destroy();
    screensaverHandle = null;
  }
  openLibrary(query);
}

function ensureTvPairing(): TvPairingController {
  if (!tvPairing) {
    const storedState = loadTvSyncState();
    tvPairing = new TvPairingController({
      initialState: storedState
        ? { ...storedState, settings: storedState.settings ?? preferences }
        : {
            channels,
            pseudonym: tvPseudonym,
            settings: preferences,
            updatedAt: 0
          },
      onMessage: handleRemoteMessage,
      onState: applyTvSyncState
    });
    void tvPairing.start();
  }
  return tvPairing;
}

function updateLocalCatalog(nextChannels: LiveChannel[], persist: boolean): void {
  if (tvPairing) {
    tvPairing.setLocalState({ channels: nextChannels }, persist);
    return;
  }
  if (!persist) return;
  const current = loadTvSyncState();
  saveTvSyncState({
    channels: nextChannels,
    pseudonym: tvPseudonym,
    settings: preferences,
    updatedAt: Math.max(Date.now(), (current?.updatedAt ?? 0) + 1)
  });
}

function openSettings(): void {
  if (hasPlaybackLock() || settingsHandle || playerHandle || libraryHandle || screensaverHandle) return;
  clearLiveBackdrop();
  const pairing = ensureTvPairing();
  settingsHandle = openSettingsPanel({
    getPreferences: () => preferences,
    pairing,
    getPseudonym: () => tvPseudonym,
    getShieldStatus: getStreamGuardStatus,
    onPreferencesChange: changePreferences,
    onDetectRegion: async () => applySmartRegion(),
    onClearLocalData: async () => {
      await clearAllLocalData();
      window.location.reload();
    },
    onSynchronizeShield: () => {
      void synchronizeBlocklist();
      settingsHandle?.refresh();
    },
    onOpenScreensaver: () => {
      screensaverHandle = openScreensaver(() => {
        screensaverHandle?.destroy();
        screensaverHandle = null;
        render();
      });
    },
    onStopPairing: () => {
      tvPairing?.close();
      tvPairing = null;
      settingsHandle?.destroy();
      settingsHandle = null;
      render();
    },
    onRemoteCommand: (command: RemoteCommand, value?: string) => {
      const keepsSettingsOpen = ['back', 'home', 'search', 'volume_up', 'volume_down', 'mute'].includes(command);
      if (!keepsSettingsOpen && settingsHandle) {
        settingsHandle.destroy();
        settingsHandle = null;
      }
      handleRemoteMessage({
        type: 'command',
        command,
        ...(value === undefined ? {} : { value })
      });
      if (command === 'volume_up' || command === 'volume_down' || command === 'mute') {
        settingsHandle?.refresh();
      }
    },
    onClose: () => {
      settingsHandle?.destroy();
      settingsHandle = null;
      render();
    }
  });
}

function handleRemoteMessage(message: SyncMessage): void {
  handleTvSyncMessage(message, {
    onNavigate: navigateFromRemote,
    onSelect: selectFocusedItem,
    onBack: closeTopOverlay,
    onHome: goHome,
    onSearch: searchFromRemote,
    onPlay: playChannelFromRemote,
    onVolume: adjustVolume,
    onMute: toggleMute
  });
}

function playChannelFromRemote(channel: LiveChannel): void {
  if (hasPlaybackLock()) return;
  closePlayer();
  if (guideHandle) {
    guideHandle.destroy();
    guideHandle = null;
  }
  closeLibrary();
  if (settingsHandle) {
    settingsHandle.destroy();
    settingsHandle = null;
  }
  if (screensaverHandle) {
    screensaverHandle.destroy();
    screensaverHandle = null;
  }
  const target = channels.find((item) => item.id === channel.id) ?? channel;
  const rejection = getStreamRejection(target.streamUrl, target);
  if (rejection) {
    showPreviewLock(rejection);
    return;
  }
  if (!channels.some((item) => item.id === target.id)) {
    channels = [target, ...channels].slice(0, 100);
  }
  status = 'ready';
  activateItem({ kind: 'channel', data: target });
  render();
}

function navigateFromRemote(direction: 'left' | 'right' | 'up' | 'down'): void {
  if (updateHandle) {
    updateHandle.navigate(direction);
    return;
  }
  if (hasPlaybackLock() || playerHandle || settingsHandle || screensaverHandle) return;
  if (guideHandle) {
    guideHandle.navigate(direction);
    return;
  }
  if (libraryHandle) {
    libraryHandle.navigate(direction);
    return;
  }
  if (homeFocus === 'settings') {
    if (direction === 'down') {
      const epgVisible = !epgSlot.hidden && Boolean(epgSlot.querySelector('[data-role="epg-card"]'));
      headerSlot.querySelector<HTMLElement>('[data-role="settings-btn"]')?.blur();
      if (epgVisible) {
        homeFocus = 'epg';
        epgSlot.querySelector('.home-epg')?.classList.add('is-focused');
        focusEpgStrip(epgSlot);
      } else {
        homeFocus = 'ribbon';
        updateRibbonFocus(focusedIndex);
      }
    }
    return;
  }
  if (homeFocus === 'epg') {
    if (direction === 'up') {
      homeFocus = 'settings';
      epgSlot.querySelector('.home-epg')?.classList.remove('is-focused');
      headerSlot.querySelector<HTMLElement>('[data-role="settings-btn"]')?.focus();
      return;
    }
    if (direction === 'down') {
      homeFocus = 'ribbon';
      epgSlot.querySelector('.home-epg')?.classList.remove('is-focused');
      updateRibbonFocus(focusedIndex);
      return;
    }
    return;
  }
  const count = getDockItems().length;
  if (direction === 'down') {
    openTvGuide();
    return;
  }
  if (direction === 'up') {
    const epgVisible = !epgSlot.hidden && Boolean(epgSlot.querySelector('[data-role="epg-card"]'));
    if (epgVisible) {
      homeFocus = 'epg';
      epgSlot.querySelector('.home-epg')?.classList.add('is-focused');
      focusEpgStrip(epgSlot);
    } else {
      homeFocus = 'settings';
      headerSlot.querySelector<HTMLElement>('[data-role="settings-btn"]')?.focus();
    }
    return;
  }
  if (count === 0) return;
  const offset = direction === 'right' ? 1 : -1;
  const nextIndex = Math.max(0, Math.min(count - 1, focusedIndex + offset));
  if (nextIndex !== focusedIndex) updateRibbonFocus(nextIndex);
}

function selectFocusedItem(): void {
  if (updateHandle) {
    updateHandle.select();
    return;
  }
  if (hasPlaybackLock()) return;
  if (guideHandle) {
    guideHandle.select();
    return;
  }
  if (homeFocus === 'settings' && !libraryHandle) {
    openSettings();
    return;
  }
  if (homeFocus === 'epg' && !libraryHandle) {
    openTvGuide();
    return;
  }
  if (libraryHandle) {
    libraryHandle.select();
    return;
  }
  if (playerHandle || settingsHandle || screensaverHandle) return;
  const selected = getDockItems()[focusedIndex];
  if (selected) activateItem(selected);
}

function closeTopOverlay(): void {
  if (updateHandle) {
    if (updateHandle.forced) return;
    updateHandle.destroy();
    updateHandle = null;
    render();
    return;
  }
  if (hasPlaybackLock()) return;
  if (screensaverHandle) {
    screensaverHandle.destroy();
    screensaverHandle = null;
  } else if (playerHandle) {
    closePlayer();
  } else if (guideHandle) {
    guideHandle.destroy();
    guideHandle = null;
  } else if (libraryHandle) {
    closeLibrary();
  } else if (settingsHandle) {
    settingsHandle.destroy();
    settingsHandle = null;
  }
  render();
}

function goHome(): void {
  if (updateHandle?.forced) return;
  if (updateHandle) {
    updateHandle.destroy();
    updateHandle = null;
  }
  if (hasPlaybackLock()) return;
  if (screensaverHandle) {
    screensaverHandle.destroy();
    screensaverHandle = null;
  }
  closePlayer();
  if (guideHandle) {
    guideHandle.destroy();
    guideHandle = null;
  }
  closeLibrary();
  if (settingsHandle) {
    settingsHandle.destroy();
    settingsHandle = null;
  }
  focusedIndex = 0;
  homeFocus = 'ribbon';
  render();
}

function applyTvSyncState(state: TvSyncState): void {
  const previousRegion = preferences.region;
  const previousLocale = preferences.locale;
  if (state.settings) {
    preferences = mergePreferences(preferences, state.settings);
    activeRegion = preferences.region;
    if (previousRegion !== preferences.region) {
      catalogRegion = preferences.region;
      regionHint = undefined;
      smartRegion = null;
    }
    setLocale(preferences.locale);
    saveLocale(preferences.locale);
    saveRegion(preferences.region);
    savePreferences(preferences);
    applyPreferencesToDocument(preferences);
    applyWallpaper();
    restartWallpaperTimer();
  }

  const nextChannels = state.channels
    .filter(isLiveChannel)
    .filter((channel) => !getStreamRejection(channel.streamUrl, channel))
    .slice(0, 100);
  const catalogChanged =
    nextChannels.length !== channels.length ||
    nextChannels.some((channel, index) => {
      const current = channels[index];
      return !current || current.id !== channel.id || current.streamUrl !== channel.streamUrl;
    });
  const regionChanged = previousRegion !== preferences.region;
  tvPseudonym = state.pseudonym;

  // A settings-only state update must not cancel an in-flight catalog verification.
  if (!catalogChanged && !regionChanged && (status === 'loading' || status === 'verifying')) {
    settingsHandle?.refresh();
    return;
  }
  if (catalogChanged || regionChanged) activeAbort?.abort();
  channels = nextChannels;
  saveFavorites(channels.map((channel) => channel.id));
  if (catalogChanged || regionChanged) focusedIndex = 0;
  status = channels.length > 0 || hasApplicationContent() ? 'ready' : 'empty';
  render();
  settingsHandle?.refresh();
  if (regionChanged) void loadRegionContent(preferences.region);
  else if (previousLocale !== preferences.locale) void loadRegionContent(catalogRegion);
}

function adjustVolume(delta: number): void {
  const video = document.querySelector<HTMLVideoElement>('.player-video') ?? liveBackdropVideo;
  video.volume = Math.max(0, Math.min(1, video.volume + delta));
}

function toggleMute(): void {
  const video = document.querySelector<HTMLVideoElement>('.player-video') ?? liveBackdropVideo;
  video.muted = !video.muted;
}

async function applySmartRegion(): Promise<{ ok: boolean; region?: string; vpnDetected?: boolean }> {
  const requestedRegion = preferences.region;
  const requestedLocale = preferences.locale;
  const detected = await detectSmartRegion(requestedRegion, requestedLocale);
  if (preferences.region !== requestedRegion || preferences.locale !== requestedLocale) {
    return { ok: false };
  }
  smartRegion = detected;
  if (detected.source !== 'ip' || !detected.location) {
    regionHint = undefined;
    const shouldRestorePreference = catalogRegion !== requestedRegion;
    catalogRegion = requestedRegion;
    if (shouldRestorePreference) {
      await loadRegionContent(requestedRegion);
    } else {
      render();
    }
    return { ok: false, vpnDetected: detected.vpnDetected };
  }
  regionHint = {
    country: detected.location.country,
    subdivision: detected.location.subdivision,
    city: detected.location.city,
    timezone: detected.location.timezone
  };
  // A coherent travel result can change the catalog country without changing
  // the user's saved language or explicit region preference.
  await loadRegionContent(detected.region);
  return { ok: true, region: detected.region };
}

async function loadRegionContent(regionCode: string, restoreSavedState = false): Promise<void> {
  activeAbort?.abort();
  catalogRegion = regionCode;
  const abort = new AbortController();
  activeAbort = abort;

  apps = isDemoMode() ? [] : getInstalledNativeApps();
  if (isDemoMode()) {
    channels = [...DEMO_CHANNELS];
    activeRegion = 'US';
    catalogRegion = 'US';
    focusedIndex = 0;
    status = 'ready';
    render();
    return;
  }
  const savedState = restoreSavedState ? loadTvSyncState() : null;
  if (savedState) {
    if (savedState.settings) {
      preferences = mergePreferences(preferences, savedState.settings);
      activeRegion = preferences.region;
      setLocale(preferences.locale);
      saveLocale(preferences.locale);
      saveRegion(preferences.region);
      savePreferences(preferences);
      applyPreferencesToDocument(preferences);
      applyWallpaper();
      restartWallpaperTimer();
      catalogRegion = preferences.region;
    }
    channels = savedState.channels
      .filter(isLiveChannel)
      .filter((channel) => !getStreamRejection(channel.streamUrl, channel));
    saveFavorites(channels.map((channel) => channel.id));
    tvPseudonym = savedState.pseudonym;
    focusedIndex = 0;
    status = channels.length > 0 || hasApplicationContent() ? 'ready' : 'empty';
    // Render restored favorites immediately, then refresh the filter after sync.
    render();
    await streamGuard.ready();
    if (abort.signal.aborted) return;
    const filtered = channels.filter((channel) => !getStreamRejection(channel.streamUrl, channel));
    if (filtered.length !== channels.length) {
      channels = filtered;
      saveFavorites(channels.map((channel) => channel.id));
      status = channels.length > 0 || hasApplicationContent() ? 'ready' : 'empty';
      render();
    }
    if (channels.length > 0) return;
  }

  channels = [];
  focusedIndex = 0;
  status = 'loading';
  render();
  await streamGuard.ready();
  if (abort.signal.aborted) return;

  try {
    const fetched = await getCandidateChannelsByRegion(regionCode, getLocale(), 120, regionHint);
    if (abort.signal.aborted) return;
    const candidates = fetched.filter((channel) => !getStreamRejection(channel.streamUrl, channel));
    if (candidates.length === 0) {
      updateLocalCatalog(channels, !restoreSavedState);
      status = hasApplicationContent() ? 'ready' : 'empty';
      render();
      return;
    }

    status = 'verifying';
    render();
    const candidateOrder = new Map(candidates.map((channel, index) => [channel.id, index] as const));
    let lastVerifyRenderAt = 0;
    await verifyActiveChannels(candidates, {
      concurrency: 8,
      maxActive: 60,
      signal: abort.signal,
      onActive: (live) => {
        if (abort.signal.aborted || getStreamRejection(live.streamUrl, live)) return;
        if (channels.some((c) => c.id === live.id)) return;
        const previousFocusedId = channels[focusedIndex]?.id;
        channels = [...channels, live].sort(
          (a, b) => (candidateOrder.get(a.id) ?? 999) - (candidateOrder.get(b.id) ?? 999)
        );
        if (previousFocusedId) {
          const restored = channels.findIndex((c) => c.id === previousFocusedId);
          if (restored >= 0) focusedIndex = restored;
        }
        const now = Date.now();
        if (now - lastVerifyRenderAt >= 180) {
          lastVerifyRenderAt = now;
          render();
        }
      }
    });
    if (abort.signal.aborted) return;
    updateLocalCatalog(channels, !restoreSavedState);
    status = channels.length > 0 || hasApplicationContent() ? 'ready' : 'empty';
    render();
  } catch {
    if (abort.signal.aborted) return;
    status = hasApplicationContent() ? 'ready' : 'error';
    render();
  }
}

attachDpad({
  onLeft: () => navigateFromRemote('left'),
  onRight: () => navigateFromRemote('right'),
  onUp: () => navigateFromRemote('up'),
  onDown: () => navigateFromRemote('down'),
  onSelect: selectFocusedItem,
  onBack: closeTopOverlay
});

if (!isDemoMode()) {
  registerServiceWorker();
}
const pruneBlockedChannels = (): void => {
  const nextChannels = channels.filter(
    (channel) => !getStreamRejection(channel.streamUrl, channel)
  );
  if (nextChannels.length === channels.length) return;
  channels = nextChannels;
  saveFavorites(channels.map((channel) => channel.id));
  updateLocalCatalog(channels, true);
  status = channels.length > 0 || hasApplicationContent() ? 'ready' : 'empty';
  render();
  settingsHandle?.refresh();
};
subscribeToStreamGuard(pruneBlockedChannels);
subscribeRemoteGate(pruneBlockedChannels);
startStreamGuard();
window.addEventListener('beforeunload', () => tvPairing?.close(), { once: true });
ensureTvPairing();
void loadRegionContent(activeRegion, true);
if (initialGuideCategory) {
  const cat = initialGuideCategory;
  initialGuideCategory = null;
  window.setTimeout(() => openTvGuide(cat), 250);
}

attachNumericZap({
  isActive: () => !updateHandle && !playerHandle && !settingsHandle && !libraryHandle && !guideHandle && !screensaverHandle && !previewLockHandle,
  onTune: (channelNumber) => {
    const channelItems = getDockItems().filter((item) => item.kind === 'channel');
    const target = channelItems[channelNumber - 1];
    if (target) activateItem(target);
  }
});

startReminderWatcher((reminder) => {
  showReminderToast(reminder.channelId, reminder.channelName, reminder.title);
});

void refreshWeather(activeRegion);
window.setTimeout(() => {
  void checkForAppUpdate(getLocale()).then((info) => {
    if (!info || updateHandle) return;
    updateHandle = openUpdateModal(info, () => {
      updateHandle?.destroy();
      updateHandle = null;
      render();
    });
  });
}, 1800);
// ipwho.is is strictly opt-in: region detection is only triggered when the
// user explicitly clicks the button in Settings.
}
