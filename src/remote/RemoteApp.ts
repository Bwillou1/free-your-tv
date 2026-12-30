import type { LiveChannel } from '../core/iptvApi';
import { getBranding } from '../config/branding';
import { WALLPAPERS } from '../config/wallpapers';
import {
  loadPreferences,
  TEXT_SCALE_OPTIONS,
  WALLPAPER_INTERVAL_OPTIONS,
  type TvPreferences,
  type TvPreferencesPatch
} from '../core/preferences';
import { setLocale, t } from '../i18n';
import { registerServiceWorker } from '../pwa/registerServiceWorker';
import { getAppBaseUrl } from '../pwa/paths';
import type { PairingStatus } from '../sync/PairingTypes';
import {
  loadPhonePairing,
  parsePairingPayload,
  savePhonePairing,
  type RemoteCommand,
  type SyncMessage
} from '../sync/protocol';
import { RemotePairingController } from '../sync/RemotePairingController';
import { renderChannelPicker, type ChannelPickerHandle } from './ChannelPicker';
import { renderRemoteControls, type RemoteControlsHandle } from './RemoteControls';

export function startRemoteApp(root: HTMLElement): void {
  setLocale(loadPreferences().locale);
  registerServiceWorker();

  const fromUrl = parsePairingPayload(new URLSearchParams(window.location.search));
  if (fromUrl) {
    savePhonePairing(fromUrl);
  }
  const payload = fromUrl ?? loadPhonePairing();
  if (!payload) {
    root.innerHTML = `
      <main class="remote-shell remote-missing">
        <section class="remote-glass-card">
          <span class="remote-eyebrow">${getBranding().appName}</span>
          <h1>${t('remote.title')}</h1>
          <p>${t('remote.missingPair')}</p>
          <a class="remote-glass-button" href="${getAppBaseUrl().toString()}">${t('remote.backToTv')}</a>
        </section>
      </main>
    `;
    return;
  }

  let controller: RemotePairingController | null = null;
  let controls: RemoteControlsHandle | null = null;
  let picker: ChannelPickerHandle | null = null;
  let connected = false;
  let profileDirty = false;
  let remotePreferences: TvPreferences = loadPreferences();

  root.innerHTML = `
    <main class="remote-shell">
      <header class="remote-header">
        <div>
          <span class="remote-eyebrow">${getBranding().appName}</span>
          <h1>${t('remote.title')}</h1>
        </div>
        <span class="remote-connection" data-role="connection" data-status="connecting">${t('remote.status.connecting')}</span>
      </header>
      <section class="remote-profile">
        <form data-role="profile-form">
          <label for="remote-pseudonym">${t('profile.label')}</label>
          <div class="remote-profile-row">
            <input id="remote-pseudonym" data-role="pseudonym" type="text" maxlength="40" autocomplete="nickname" placeholder="${t('profile.placeholder')}" />
            <button type="submit" class="remote-glass-button" data-role="save-profile" disabled>${t('profile.save')}</button>
          </div>
        </form>
      </section>
      <nav class="remote-tabs" role="tablist" aria-label="${t('remote.title')}">
        <button type="button" class="remote-tab active" data-remote-tab="remote" role="tab">${t('remote.remoteTab')}</button>
        <button type="button" class="remote-tab" data-remote-tab="channels" role="tab">${t('remote.channelsTab')}</button>
        <button type="button" class="remote-tab" data-remote-tab="settings" role="tab">${t('remote.settingsTab')}</button>
      </nav>
      <div class="remote-panels">
        <div data-role="remote-panel" role="tabpanel"></div>
        <div data-role="channels-panel" role="tabpanel" hidden></div>
        <section class="remote-settings" data-role="settings-panel" role="tabpanel" hidden>
          <h2>${t('remote.settingsTitle')}</h2>
          <p>${t('remote.settingsHint')}</p>
          <form data-role="tv-settings-form">
            <label for="remote-text-scale">${t('settings.textSize')}</label>
            <select id="remote-text-scale" data-role="remote-text-scale">
              ${TEXT_SCALE_OPTIONS.map((scale) => `<option value="${scale}">${t(`settings.textScale.${scale}`)}</option>`).join('')}
            </select>
            <label for="remote-wallpaper-interval">${t('settings.wallpaperInterval')}</label>
            <select id="remote-wallpaper-interval" data-role="remote-wallpaper-interval">
              ${WALLPAPER_INTERVAL_OPTIONS.map((minutes) => `<option value="${minutes}">${t(`settings.interval.${minutes}`)}</option>`).join('')}
            </select>
            <div class="remote-settings-actions">
              <button type="button" class="remote-glass-button" data-role="remote-next-wallpaper">${t('remote.nextWallpaper')}</button>
              <button type="submit" class="remote-send-button">${t('remote.applySettings')}</button>
            </div>
          </form>
        </section>
      </div>
      <p class="remote-p2p-note">${t('remote.p2pNote')}</p>
      <p class="remote-notice" data-role="remote-notice" aria-live="polite"></p>
    </main>
  `;

  function renderRemoteSettings(): void {
    document.documentElement.dataset.textScale = remotePreferences.textScale;
    const textScale = root.querySelector<HTMLSelectElement>('[data-role="remote-text-scale"]');
    const interval = root.querySelector<HTMLSelectElement>('[data-role="remote-wallpaper-interval"]');
    if (textScale) textScale.value = remotePreferences.textScale;
    if (interval) interval.value = String(remotePreferences.wallpaperIntervalMinutes);
  }

  function sendSettings(patch: TvPreferencesPatch): void {
    remotePreferences = { ...remotePreferences, ...patch };
    renderRemoteSettings();
    send(
      { type: 'settings', settings: patch, updatedAt: Date.now() },
      t('remote.settingsSaved')
    );
  }

  renderRemoteSettings();

  function setStatus(status: PairingStatus): void {
    connected = status === 'connected';
    const element = root.querySelector<HTMLElement>('[data-role="connection"]');
    if (element) {
      element.textContent = t(`remote.status.${status}`);
      element.dataset.status = status;
    }
    controls?.setEnabled(connected);
    picker?.setEnabled(connected);
    const saveProfile = root.querySelector<HTMLButtonElement>('[data-role="save-profile"]');
    if (saveProfile) saveProfile.disabled = !connected;
    root.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('[data-role="settings-panel"] button, [data-role="settings-panel"] select').forEach((control) => {
      control.disabled = !connected;
    });
  }

  function send(message: SyncMessage, successNotice = ''): void {
    if (!controller || !connected) {
      setStatus('error');
      return;
    }
    try {
      void controller
        .send(message)
        .then(() => {
          const notice = root.querySelector<HTMLElement>('[data-role="remote-notice"]');
          if (notice) notice.textContent = successNotice;
        })
        .catch(() => setStatus('error'));
    } catch {
      setStatus('error');
    }
  }

  function sendCommand(command: RemoteCommand, value?: string): void {
    send(value === undefined ? { type: 'command', command } : { type: 'command', command, value });
  }

  function sendChannels(channels: LiveChannel[]): void {
    send({ type: 'favorites', channels, updatedAt: Date.now() });
  }

  function sendPlay(channel: LiveChannel): void {
    send({ type: 'play', channel });
  }

  controls = renderRemoteControls(root.querySelector<HTMLElement>('[data-role="remote-panel"]')!, {
    enabled: false,
    onCommand: sendCommand
  });
  picker = renderChannelPicker(root.querySelector<HTMLElement>('[data-role="channels-panel"]')!, {
    enabled: false,
    onSend: sendChannels,
    onPlay: sendPlay
  });

  root.querySelectorAll<HTMLButtonElement>('[data-remote-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      const tab = button.dataset.remoteTab;
      root.querySelectorAll('[data-remote-tab]').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      const remotePanel = root.querySelector<HTMLElement>('[data-role="remote-panel"]');
      const channelsPanel = root.querySelector<HTMLElement>('[data-role="channels-panel"]');
      const settingsPanel = root.querySelector<HTMLElement>('[data-role="settings-panel"]');
      if (remotePanel) remotePanel.hidden = tab !== 'remote';
      if (channelsPanel) channelsPanel.hidden = tab !== 'channels';
      if (settingsPanel) settingsPanel.hidden = tab !== 'settings';
    });
  });

  root.querySelector<HTMLFormElement>('[data-role="tv-settings-form"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const textScale = root.querySelector<HTMLSelectElement>('[data-role="remote-text-scale"]')?.value;
    const wallpaperIntervalMinutes = Number(
      root.querySelector<HTMLSelectElement>('[data-role="remote-wallpaper-interval"]')?.value
    );
    sendSettings({
      ...(textScale ? { textScale: textScale as TvPreferences['textScale'] } : {}),
      ...(Number.isFinite(wallpaperIntervalMinutes)
        ? { wallpaperIntervalMinutes }
        : {})
    });
  });
  root.querySelector('[data-role="remote-next-wallpaper"]')?.addEventListener('click', () => {
    sendSettings({ wallpaperIndex: (remotePreferences.wallpaperIndex + 1) % WALLPAPERS.length });
  });

  root.querySelector<HTMLInputElement>('[data-role="pseudonym"]')?.addEventListener('input', () => {
    profileDirty = true;
  });

  root.querySelector<HTMLFormElement>('[data-role="profile-form"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = root.querySelector<HTMLInputElement>('[data-role="pseudonym"]');
    const pseudonym = input?.value.trim() ?? '';
    if (!pseudonym) {
      const notice = root.querySelector<HTMLElement>('[data-role="remote-notice"]');
      if (notice) notice.textContent = t('profile.required');
      return;
    }
    send({ type: 'profile', pseudonym, updatedAt: Date.now() }, t('profile.saved'));
    profileDirty = false;
  });

  controller = new RemotePairingController(payload, {
    onStatus: setStatus,
    onMessage: (message) => {
      const notice = root.querySelector<HTMLElement>('[data-role="remote-notice"]');
      if (message.type === 'state') {
        picker?.setSelectedChannels(message.channels);
        const input = root.querySelector<HTMLInputElement>('[data-role="pseudonym"]');
        if (input && !profileDirty) input.value = message.pseudonym;
        if (message.settings) {
          remotePreferences = message.settings;
          renderRemoteSettings();
        }
        if (notice) notice.textContent = '';
        return;
      }
      if (message.type === 'notice' && notice) notice.textContent = message.text;
    }
  });
  setStatus('connecting');
  void controller.start().catch(() => setStatus('error'));
  window.addEventListener('beforeunload', () => controller?.close(), { once: true });
}
