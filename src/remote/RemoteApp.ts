import type { LiveChannel } from '../core/iptvApi';
import { getBranding } from '../config/branding';
import { WALLPAPERS } from '../config/wallpapers';
import {
  loadPreferences,
  savePreferences,
  TEXT_SCALE_OPTIONS,
  WALLPAPER_INTERVAL_OPTIONS,
  type TvPreferences,
  type TvPreferencesPatch
} from '../core/preferences';
import { getLocale, setLocale, SUPPORTED_LOCALES, t, type Locale } from '../i18n';
import { registerServiceWorker } from '../pwa/registerServiceWorker';
import { getAppBaseUrl } from '../pwa/paths';
import type { PairingStatus } from '../sync/PairingTypes';
import {
  loadPhonePairing,
  parsePairingPayload,
  savePhonePairing,
  type RemoteCommand,
  type SyncChannel,
  type SyncMessage
} from '../sync/protocol';
import { RemotePairingController } from '../sync/RemotePairingController';
import { renderChannelPicker, type ChannelPickerHandle } from './ChannelPicker';
import { renderRemoteControls, type RemoteControlsHandle } from './RemoteControls';

export function startRemoteApp(root: HTMLElement): void {
  const urlLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
  const initialLocale = SUPPORTED_LOCALES.find((l) => l.code === urlLang)?.code ?? loadPreferences().locale;
  setLocale(initialLocale);
  registerServiceWorker();

  // Pairing secrets arrive in the URL fragment (#tv=…&token=…) so they are
  // never sent to the server; the legacy ?tv=&token= form is still accepted.
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const searchParams = new URLSearchParams(window.location.search);
  const fromUrl = parsePairingPayload(hashParams) ?? parsePairingPayload(searchParams);
  const hasLegacyTruncatedPairCode = hashParams.has('pair') || searchParams.has('pair');
  if (fromUrl) {
    savePhonePairing(fromUrl);
    // Scrub the secret from the address bar and history immediately (F1).
    try {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.hash = '';
      cleanUrl.searchParams.delete('tv');
      cleanUrl.searchParams.delete('token');
      cleanUrl.searchParams.delete('exp');
      cleanUrl.searchParams.delete('pair');
      window.history.replaceState(null, '', cleanUrl.toString());
    } catch {
      // If history cleanup is unavailable, the in-memory payload still works.
    }
  }
  // Truncated legacy (?pair=XXXX) links never authenticate a session.
  const payload = fromUrl ?? (hasLegacyTruncatedPairCode ? null : loadPhonePairing());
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
  let currentStatus: PairingStatus = 'connecting';
  let activeTab: 'remote' | 'channels' | 'settings' = 'remote';
  let profileDirty = false;
  let savedPseudonym = '';
  let savedChannels: SyncChannel[] = [];
  let remotePreferences: TvPreferences = { ...loadPreferences(), locale: initialLocale };

  function renderRemoteSettings(): void {
    document.documentElement.dataset.textScale = remotePreferences.textScale;
    const langSelect = root.querySelector<HTMLSelectElement>('[data-role="remote-language"]');
    const textScale = root.querySelector<HTMLSelectElement>('[data-role="remote-text-scale"]');
    const interval = root.querySelector<HTMLSelectElement>('[data-role="remote-wallpaper-interval"]');
    if (langSelect) langSelect.value = getLocale();
    if (textScale) textScale.value = remotePreferences.textScale;
    if (interval) interval.value = String(remotePreferences.wallpaperIntervalMinutes);
  }

  function setStatus(status: PairingStatus): void {
    currentStatus = status;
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
      if (control.dataset.role === 'remote-language') {
        control.disabled = false;
        return;
      }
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

  function sendSettings(patch: TvPreferencesPatch): void {
    remotePreferences = { ...remotePreferences, ...patch };
    renderRemoteSettings();
    send(
      { type: 'settings', settings: patch, updatedAt: Date.now() },
      t('remote.settingsSaved')
    );
  }

  function sendCommand(command: RemoteCommand, value?: string): void {
    send(value === undefined ? { type: 'command', command } : { type: 'command', command, value });
  }

  function sendChannels(channels: LiveChannel[]): void {
    savedChannels = channels;
    send({ type: 'favorites', channels, updatedAt: Date.now() });
  }

  function sendPlay(channel: LiveChannel): void {
    send({ type: 'play', channel });
  }

  function renderShell(): void {
    root.innerHTML = `
      <main class="remote-shell">
        <header class="remote-header">
          <div>
            <span class="remote-eyebrow">${getBranding().appName}</span>
            <h1>${t('remote.title')}</h1>
          </div>
          <span class="remote-connection" data-role="connection" data-status="${currentStatus}">${t(`remote.status.${currentStatus}`)}</span>
        </header>
        <section class="remote-profile">
          <form data-role="profile-form">
            <label for="remote-pseudonym">${t('profile.label')}</label>
            <div class="remote-profile-row">
              <input id="remote-pseudonym" data-role="pseudonym" type="text" maxlength="24" placeholder="${t('profile.placeholder')}" autocomplete="off" />
              <button type="submit" class="remote-glass-button" data-role="save-profile" disabled>${t('profile.save')}</button>
            </div>
          </form>
        </section>
        <nav class="remote-tabs" role="tablist" aria-label="${t('remote.title')}">
          <button type="button" class="remote-tab ${activeTab === 'remote' ? 'active' : ''}" data-remote-tab="remote" role="tab">${t('remote.remoteTab')}</button>
          <button type="button" class="remote-tab ${activeTab === 'channels' ? 'active' : ''}" data-remote-tab="channels" role="tab">${t('remote.channelsTab')}</button>
          <button type="button" class="remote-tab ${activeTab === 'settings' ? 'active' : ''}" data-remote-tab="settings" role="tab">${t('remote.settingsTab')}</button>
        </nav>
        <div class="remote-panels">
          <div data-role="remote-panel" role="tabpanel" ${activeTab !== 'remote' ? 'hidden' : ''}></div>
          <div data-role="channels-panel" role="tabpanel" ${activeTab !== 'channels' ? 'hidden' : ''}></div>
          <section class="remote-settings" data-role="settings-panel" role="tabpanel" ${activeTab !== 'settings' ? 'hidden' : ''}>
            <h2>${t('remote.settingsTitle')}</h2>
            <p>${t('remote.settingsHint')}</p>
            <form data-role="tv-settings-form">
              <label for="remote-language">${t('settings.language')}</label>
              <select id="remote-language" data-role="remote-language">
                ${SUPPORTED_LOCALES.map((loc) => `<option value="${loc.code}">${loc.label}</option>`).join('')}
              </select>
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

    controls = renderRemoteControls(root.querySelector<HTMLElement>('[data-role="remote-panel"]')!, {
      enabled: connected,
      onCommand: sendCommand
    });
    picker = renderChannelPicker(root.querySelector<HTMLElement>('[data-role="channels-panel"]')!, {
      enabled: connected,
      onSend: sendChannels,
      onPlay: sendPlay
    });
    if (savedChannels.length > 0) picker.setSelectedChannels(savedChannels);
    const pseudoInput = root.querySelector<HTMLInputElement>('[data-role="pseudonym"]');
    if (pseudoInput && savedPseudonym) pseudoInput.value = savedPseudonym;

    renderRemoteSettings();
    setStatus(currentStatus);

    root.querySelectorAll<HTMLButtonElement>('[data-remote-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        const tab = button.dataset.remoteTab as 'remote' | 'channels' | 'settings' | undefined;
        if (!tab) return;
        activeTab = tab;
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

    root.querySelector<HTMLSelectElement>('[data-role="remote-language"]')?.addEventListener('change', (event) => {
      const nextLocale = (event.currentTarget as HTMLSelectElement).value as Locale;
      setLocale(nextLocale);
      savePreferences({ ...loadPreferences(), locale: nextLocale });
      remotePreferences = { ...remotePreferences, locale: nextLocale };
      renderShell();
      if (connected) {
        sendSettings({ locale: nextLocale });
      }
    });

    root.querySelector<HTMLFormElement>('[data-role="tv-settings-form"]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const nextLocale = root.querySelector<HTMLSelectElement>('[data-role="remote-language"]')?.value as Locale | undefined;
      const textScale = root.querySelector<HTMLSelectElement>('[data-role="remote-text-scale"]')?.value;
      const wallpaperIntervalMinutes = Number(
        root.querySelector<HTMLSelectElement>('[data-role="remote-wallpaper-interval"]')?.value
      );
      sendSettings({
        ...(nextLocale ? { locale: nextLocale } : {}),
        ...(textScale ? { textScale: textScale as TvPreferences['textScale'] } : {}),
        ...(Number.isFinite(wallpaperIntervalMinutes)
          ? { wallpaperIntervalMinutes }
          : {})
      });
    });
    root.querySelector('[data-role="remote-next-wallpaper"]')?.addEventListener('click', () => {
      sendSettings({ wallpaperIndex: (remotePreferences.wallpaperIndex + 1) % WALLPAPERS.length });
    });

    root.querySelector<HTMLInputElement>('[data-role="pseudonym"]')?.addEventListener('input', (event) => {
      profileDirty = true;
      savedPseudonym = (event.currentTarget as HTMLInputElement).value;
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
      savedPseudonym = pseudonym;
      send({ type: 'profile', pseudonym, updatedAt: Date.now() }, t('profile.saved'));
      profileDirty = false;
    });
  }

  renderShell();

  controller = new RemotePairingController(payload, {
    onStatus: setStatus,
    onMessage: (message) => {
      const notice = root.querySelector<HTMLElement>('[data-role="remote-notice"]');
      if (message.type === 'state') {
        savedChannels = message.channels;
        picker?.setSelectedChannels(message.channels);
        const input = root.querySelector<HTMLInputElement>('[data-role="pseudonym"]');
        if (input && !profileDirty) {
          savedPseudonym = message.pseudonym;
          input.value = message.pseudonym;
        }
        if (message.settings) {
          remotePreferences = message.settings;
          if (message.settings.locale && message.settings.locale !== getLocale()) {
            setLocale(message.settings.locale);
            savePreferences({ ...loadPreferences(), locale: message.settings.locale });
            renderShell();
          } else {
            renderRemoteSettings();
          }
        }
        const activeNotice = root.querySelector<HTMLElement>('[data-role="remote-notice"]');
        if (activeNotice) activeNotice.textContent = '';
        return;
      }
      if (message.type === 'notice' && notice) notice.textContent = message.text;
    }
  });
  setStatus('connecting');
  void controller.start().catch(() => setStatus('error'));
  window.addEventListener('beforeunload', () => controller?.close(), { once: true });
}
