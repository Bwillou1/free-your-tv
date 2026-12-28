import { getInstalledNativeApps, launchApp, type LauncherApp } from '../../core/appProvider';
import { t } from '../../i18n';
import type { PairingStatus } from '../../sync/PairingTypes';
import type { RemoteCommand } from '../../sync/protocol';

export const ANDROID_SECTIONS = [
  'tv',
  'wifi',
  'display',
  'audio',
  'bluetooth',
  'remote',
  'apps',
  'storage',
  'about'
] as const;

export type AndroidSection = (typeof ANDROID_SECTIONS)[number];

export function hasAndroidTvBridge(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.AndroidLauncher;
  return Boolean(bridge && (bridge.launchSystemSettings || bridge.launchApp));
}

const DISPLAY_RESOLUTION_KEY = 'fytv_display_resolution';
const RESOLUTIONS = ['auto', '720p', '1080p', '2160p'] as const;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function currentVideo(): HTMLVideoElement | null {
  return (
    document.querySelector<HTMLVideoElement>('.player-video') ??
    document.getElementById('live-backdrop-video') as HTMLVideoElement | null
  );
}

function loadResolution(): string {
  try {
    const value = localStorage.getItem(DISPLAY_RESOLUTION_KEY);
    return value && RESOLUTIONS.includes(value as (typeof RESOLUTIONS)[number]) ? value : 'auto';
  } catch {
    return 'auto';
  }
}

function saveResolution(value: string): void {
  try {
    localStorage.setItem(DISPLAY_RESOLUTION_KEY, value);
  } catch {
    // The browser preference is optional when storage is restricted.
  }
}

function networkStatus(): string {
  return navigator.onLine ? t('android.online') : t('android.offline');
}

function resolutionLabel(value: string): string {
  return value === 'auto' ? t('android.auto') : value;
}

/**
 * Uses the optional native launcher bridge when it exists. Web browsers cannot
 * open Android system settings directly, so callers keep an in-app fallback.
 */
export function openNativeAndroidSettings(section: AndroidSection): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.AndroidLauncher;
  if (!bridge) return false;
  if (bridge.launchSystemSettings) {
    bridge.launchSystemSettings(section);
    return true;
  }
  if (bridge.launchApp) {
    bridge.launchApp(section === 'wifi' ? 'com.android.settings' : 'com.android.tv.settings');
    return true;
  }
  return false;
}

/** HTML for the browser-side controls available in each advanced section. */
export function androidFallbackHtml(
  section: AndroidSection,
  pairingStatus: PairingStatus
): string {
  const status = t(`pairing.status.${pairingStatus}`);
  if (section === 'tv') {
    return `
      <div class="settings-row"><span>${t('android.networkStatus')}</span><strong>${networkStatus()}</strong></div>
      <div class="settings-row"><span>${t('remote.remoteTab')}</span><strong>${status}</strong></div>
      <p class="glass-modal-text">${t('android.fallbackHint')}</p>
    `;
  }
  if (section === 'wifi') {
    return `
      <div class="settings-row"><span>${t('android.networkStatus')}</span><strong>${networkStatus()}</strong></div>
      <button type="button" class="settings-action" data-android-refresh>${t('android.refresh')}</button>
      <p class="glass-modal-text">${t('android.hardwareHint')}</p>
    `;
  }
  if (section === 'display') {
    const selected = loadResolution();
    return `
      <label class="settings-row" for="android-resolution">${t('android.previewResolution')}</label>
      <select id="android-resolution" class="settings-select" data-android-resolution>
        ${RESOLUTIONS.map(
          (resolution) =>
            `<option value="${resolution}" ${resolution === selected ? 'selected' : ''}>${resolutionLabel(resolution)}</option>`
        ).join('')}
      </select>
      <p class="glass-modal-text">${t('android.hardwareHint')}</p>
    `;
  }
  if (section === 'audio') {
    const video = currentVideo();
    const volume = video ? Math.round(video.volume * 100) : 100;
    const muted = video?.muted ?? false;
    return `
      <label class="settings-row" for="android-volume">${t('android.volume')}</label>
      <input id="android-volume" class="android-range" data-android-volume type="range" min="0" max="100" value="${volume}" />
      <output class="android-range-value" data-android-volume-value>${volume}%</output>
      <button type="button" class="settings-action" data-android-mute>${muted ? t('android.unmute') : t('android.mute')}</button>
    `;
  }
  if (section === 'remote') {
    return `
      <div class="android-section-grid">
        ${(['up', 'left', 'select', 'right', 'down', 'back', 'home', 'volume_down', 'mute', 'volume_up'] as const)
          .map((command) => {
            const label = command === 'select'
              ? t('remote.ok')
              : t(`remote.${command === 'volume_down' ? 'volumeDown' : command === 'volume_up' ? 'volumeUp' : command}`);
            return `<button type="button" class="android-section-button" data-android-remote-command="${command}">${label}</button>`;
          })
          .join('')}
      </div>
      <div class="settings-row">
        <input class="settings-select" data-android-remote-search type="search" placeholder="${t('remote.searchPlaceholder')}" aria-label="${t('remote.search')}" />
        <button type="button" class="settings-action" data-android-remote-search-submit>${t('remote.searchAction')}</button>
      </div>
      <p class="glass-modal-text">${t('android.fallbackHint')}</p>
    `;
  }
  if (section === 'bluetooth') {
    return `
      <div class="settings-row"><span>${t('remote.remoteTab')}</span><strong>${status}</strong></div>
      <p class="glass-modal-text">${t('android.hardwareHint')}</p>
    `;
  }
  if (section === 'apps') {
    const apps: LauncherApp[] = getInstalledNativeApps();
    return apps.length
      ? `<ul class="android-app-list">${apps
          .map(
            (app) => `<li class="android-app-row"><span>${escapeHtml(app.name)}</span><button type="button" class="android-app-launch" data-android-launch="${escapeHtml(app.id)}">${t('android.launch')}</button></li>`
          )
          .join('')}</ul>`
      : `<p class="glass-modal-text">${t('android.noApps')}</p>`;
  }
  if (section === 'storage') {
    return `<p class="glass-modal-text" data-role="storage-detail">${t('android.storageUnavailable')}</p>`;
  }
  return `
    <p class="glass-modal-text">free-your-tv · ${t('android.version')} 0.1.0</p>
    <p class="glass-modal-text">${t('app.tagline')}</p>
    <div class="settings-row"><span>${t('remote.remoteTab')}</span><strong>${status}</strong></div>
  `;
}

/** Binds the actual browser-side controls rendered by androidFallbackHtml. */
export function bindAndroidFallback(
  container: HTMLElement,
  section: AndroidSection,
  onChanged: () => void,
  onRemoteCommand?: (command: RemoteCommand, value?: string) => void
): void {
  container.querySelector<HTMLSelectElement>('[data-android-resolution]')?.addEventListener('change', (event) => {
    saveResolution((event.currentTarget as HTMLSelectElement).value);
  });

  const volume = container.querySelector<HTMLInputElement>('[data-android-volume]');
  const volumeValue = container.querySelector<HTMLOutputElement>('[data-android-volume-value]');
  volume?.addEventListener('input', () => {
    const nextVolume = Number(volume.value) / 100;
    const video = currentVideo();
    if (video) video.volume = nextVolume;
    if (volumeValue) volumeValue.textContent = `${volume.value}%`;
  });

  const mute = container.querySelector<HTMLButtonElement>('[data-android-mute]');
  mute?.addEventListener('click', () => {
    const video = currentVideo();
    if (video) video.muted = !video.muted;
    mute.textContent = video?.muted ? t('android.unmute') : t('android.mute');
  });

  container.querySelector('[data-android-refresh]')?.addEventListener('click', onChanged);
  container.querySelectorAll<HTMLButtonElement>('[data-android-launch]').forEach((button) => {
    button.addEventListener('click', () => {
      const app = getInstalledNativeApps().find((item) => item.id === button.dataset.androidLaunch);
      if (app) launchApp(app);
    });
  });

  if (section === 'remote' && onRemoteCommand) {
    container.querySelectorAll<HTMLButtonElement>('[data-android-remote-command]').forEach((button) => {
      button.addEventListener('click', () => {
        onRemoteCommand(button.dataset.androidRemoteCommand as RemoteCommand);
      });
    });
    const search = container.querySelector<HTMLInputElement>('[data-android-remote-search]');
    container.querySelector('[data-android-remote-search-submit]')?.addEventListener('click', () => {
      const value = search?.value.trim();
      if (value) onRemoteCommand('search', value);
    });
  }

  if (section === 'storage' && navigator.storage?.estimate) {
    void navigator.storage.estimate().then((estimate) => {
      const element = container.querySelector<HTMLElement>('[data-role="storage-detail"]');
      if (!element) return;
      const format = (bytes: number) => `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
      element.textContent = `${t('android.storageUsed')}: ${format(estimate.usage ?? 0)} / ${format(estimate.quota ?? 0)}`;
    });
  }
}
