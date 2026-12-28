import { t } from '../i18n';
import type { RemoteCommand } from '../sync/protocol';

export interface RemoteControlsProps {
  enabled: boolean;
  onCommand: (command: RemoteCommand, value?: string) => void;
}

export interface RemoteControlsHandle {
  setEnabled: (enabled: boolean) => void;
}

export function renderRemoteControls(
  container: HTMLElement,
  props: RemoteControlsProps
): RemoteControlsHandle {
  let enabled = props.enabled;
  container.innerHTML = `
    <section class="remote-controls" aria-label="${t('remote.remoteTab')}">
      <div class="remote-pad" data-role="gesture-pad">
        <button type="button" class="remote-direction remote-up" data-command="up" aria-label="${t('remote.up')}">↑</button>
        <button type="button" class="remote-direction remote-left" data-command="left" aria-label="${t('remote.left')}">←</button>
        <button type="button" class="remote-ok" data-command="select">${t('remote.ok')}</button>
        <button type="button" class="remote-direction remote-right" data-command="right" aria-label="${t('remote.right')}">→</button>
        <button type="button" class="remote-direction remote-down" data-command="down" aria-label="${t('remote.down')}">↓</button>
      </div>
      <p class="remote-hint">${t('remote.swipeHint')}</p>

      <div class="remote-button-grid">
        <button type="button" class="remote-glass-button" data-command="back">↩ <span>${t('remote.back')}</span></button>
        <button type="button" class="remote-glass-button" data-command="home">⌂ <span>${t('remote.home')}</span></button>
      </div>

      <div class="remote-volume-row">
        <button type="button" class="remote-glass-button" data-command="volume_down" aria-label="${t('remote.volumeDown')}">−</button>
        <button type="button" class="remote-glass-button" data-command="mute">${t('remote.mute')}</button>
        <button type="button" class="remote-glass-button" data-command="volume_up" aria-label="${t('remote.volumeUp')}">+</button>
      </div>

      <form class="remote-search-form" data-role="search-form">
        <label for="remote-channel-search">${t('remote.search')}</label>
        <div class="remote-search-row">
          <input id="remote-channel-search" data-role="search-input" type="search" placeholder="${t('remote.searchPlaceholder')}" autocomplete="off" />
          <button type="submit" class="remote-send-button">${t('remote.searchAction')}</button>
        </div>
      </form>
    </section>
  `;

  const send = (command: RemoteCommand, value?: string): void => {
    if (!enabled) return;
    props.onCommand(command, value);
  };

  container.querySelectorAll<HTMLButtonElement>('[data-command]').forEach((button) => {
    button.addEventListener('click', () => send(button.dataset.command as RemoteCommand));
  });

  const pad = container.querySelector<HTMLElement>('[data-role="gesture-pad"]')!;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  pad.addEventListener('pointerdown', (event) => {
    if ((event.target as HTMLElement).closest('button')) return;
    startX = event.clientX;
    startY = event.clientY;
    tracking = true;
    pad.setPointerCapture(event.pointerId);
  });
  pad.addEventListener('pointerup', (event) => {
    if (!tracking) return;
    tracking = false;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) {
      send('select');
    } else if (Math.abs(dx) > Math.abs(dy)) {
      send(dx > 0 ? 'right' : 'left');
    } else {
      send(dy > 0 ? 'down' : 'up');
    }
  });
  pad.addEventListener('pointercancel', () => {
    tracking = false;
  });

  container.querySelector<HTMLFormElement>('[data-role="search-form"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = container.querySelector<HTMLInputElement>('[data-role="search-input"]')!;
    const value = input.value.trim();
    if (value) send('search', value);
  });

  const setEnabled = (next: boolean): void => {
    enabled = next;
    container.classList.toggle('is-disabled', !enabled);
    container.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.disabled = !enabled;
    });
    const input = container.querySelector<HTMLInputElement>('[data-role="search-input"]');
    if (input) input.disabled = !enabled;
  };
  setEnabled(enabled);

  return { setEnabled };
}
