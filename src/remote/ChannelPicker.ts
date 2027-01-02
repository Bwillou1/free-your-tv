import {
  getRemoteChannels,
  getRemoteFilterOptions,
  type LiveChannel,
  type RemoteFilterOptions
} from '../core/iptvApi';
import type { SyncChannel } from '../sync/protocol';
import { t } from '../i18n';
import { loadFavorites, saveFavorites } from '../core/storage';
import { setSafeHtml } from '../ui/html';

export interface ChannelPickerProps {
  enabled: boolean;
  onSend: (channels: LiveChannel[]) => void;
  onPlay: (channel: LiveChannel) => void;
}

export interface ChannelPickerHandle {
  setEnabled: (enabled: boolean) => void;
  setSelectedChannels: (channels: SyncChannel[]) => void;
}

const PICKER_PAGE_SIZE = 40;

interface PickerFilters {
  country: string;
  language: string;
  category: string;
  query: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function renderChannelPicker(
  container: HTMLElement,
  props: ChannelPickerProps
): ChannelPickerHandle {
  let enabled = props.enabled;
  let loading = true;
  let loadError = false;
  let sent = false;
  let hasReceivedState = false;
  let allChannels: LiveChannel[] = [];
  let selected: LiveChannel[] = [];
  let pendingSelected: SyncChannel[] = [];
  let filterOptions: RemoteFilterOptions = { countries: [], languages: [], categories: [] };
  let visibleLimit = PICKER_PAGE_SIZE;
  let searchDebounce: number | null = null;
  let renderGeneration = 0;
  const filters: PickerFilters = { country: 'all', language: 'all', category: 'all', query: '' };

  setSafeHtml(container, `
    <section class="channel-picker" aria-label="${t('remote.channelsTab')}">
      <div class="remote-filter-grid">
        <label>${t('remote.country')}<select data-filter="country"></select></label>
        <label>${t('remote.language')}<select data-filter="language"></select></label>
        <label>${t('remote.category')}<select data-filter="category"></select></label>
      </div>
      <input class="picker-search" data-role="picker-search" type="search" placeholder="${t('remote.searchPlaceholder')}" />
      <div class="picker-selection-bar">
        <span data-role="selected-count"></span>
        <button type="button" class="remote-send-button" data-role="send-channels"></button>
      </div>
      <div class="picker-list" data-role="picker-list"></div>
    </section>
  `);

  const persist = (): void => saveFavorites(selected.map((channel) => channel.id));

  const updateSendButton = (): void => {
    const button = container.querySelector<HTMLButtonElement>('[data-role="send-channels"]');
    if (!button) return;
    button.disabled = !enabled || selected.length === 0;
    button.textContent = sent ? t('remote.sent') : `${t('remote.send')} (${selected.length})`;
    const count = container.querySelector<HTMLElement>('[data-role="selected-count"]');
    if (count) count.textContent = `${selected.length} ${t('remote.selected')}`;
  };

  const deliver = (): void => {
    if (!enabled) return;
    props.onSend([...selected]);
    sent = true;
    updateSendButton();
  };

  const visibleChannels = (): LiveChannel[] => {
    const query = filters.query.trim().toLowerCase();
    return allChannels.filter((channel) => {
      if (filters.country !== 'all' && channel.country !== filters.country) return false;
      if (filters.language !== 'all' && !channel.languages?.includes(filters.language)) return false;
      if (
        filters.category !== 'all' &&
        !channel.categories?.includes(filters.category) &&
        channel.category !== filters.category
      ) {
        return false;
      }
      if (query && !`${channel.name} ${channel.country} ${channel.category}`.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  };

  const renderList = (): void => {
    const list = container.querySelector<HTMLElement>('[data-role="picker-list"]');
    if (!list) return;
    const generation = ++renderGeneration;
    if (loading) {
      setSafeHtml(list, `<div class="picker-empty"><span class="spinner"></span>${t('remote.loadingChannels')}</div>`);
      updateSendButton();
      return;
    }
    if (loadError && allChannels.length === 0) {
      setSafeHtml(list, `<div class="picker-empty">${t('channels.error')}</div>`);
      updateSendButton();
      return;
    }
    const visible = visibleChannels();
    if (visible.length === 0) {
      setSafeHtml(list, `<div class="picker-empty">${t('remote.noChannels')}</div>`);
      updateSendButton();
      return;
    }
    const shown = visible.slice(0, visibleLimit);
    setSafeHtml(list, shown
      .map((channel) => {
        const selectedIndex = selected.findIndex((item) => item.id === channel.id);
        const isSelected = selectedIndex >= 0;
        return `
          <div class="picker-item ${isSelected ? 'selected' : ''}" data-channel-id="${escapeHtml(channel.id)}">
            <label class="picker-check">
              <input type="checkbox" data-select="${escapeHtml(channel.id)}" ${isSelected ? 'checked' : ''} ${!enabled ? 'disabled' : ''} />
              <span>${escapeHtml(channel.name)}</span>
            </label>
            <span class="picker-meta">${escapeHtml(channel.country)} · ${escapeHtml(channel.category)}</span>
            <button type="button" class="picker-play" data-play="${escapeHtml(channel.id)}" ${!enabled ? 'disabled' : ''}>${t('remote.watch')}</button>
            <div class="picker-move">
              <button type="button" data-move="${escapeHtml(channel.id)}" data-direction="-1" ${!enabled || !isSelected || selectedIndex === 0 ? 'disabled' : ''} aria-label="${t('remote.moveUp')}">↑</button>
              <button type="button" data-move="${escapeHtml(channel.id)}" data-direction="1" ${!enabled || !isSelected || selectedIndex === selected.length - 1 ? 'disabled' : ''} aria-label="${t('remote.moveDown')}">↓</button>
            </div>
          </div>
        `;
      })
      .join('') + (shown.length < visible.length
        ? `<button type="button" class="remote-send-button" data-role="picker-more">${t('remote.showMore')} (${visible.length - shown.length})</button>`
        : ''));
    if (generation === renderGeneration) updateSendButton();
  };

  const fillSelect = (name: 'country' | 'language' | 'category', values: string[]): void => {
    const select = container.querySelector<HTMLSelectElement>(`[data-filter="${name}"]`);
    if (!select) return;
    setSafeHtml(select, `<option value="all">${t('remote.all')}</option>${values
      .map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value.toUpperCase())}</option>`)
      .join('')}`);
  };

  container.querySelectorAll<HTMLSelectElement>('[data-filter]').forEach((select) => {
    select.addEventListener('change', () => {
      const key = select.dataset.filter as keyof PickerFilters;
      filters[key] = select.value;
      sent = false;
      visibleLimit = PICKER_PAGE_SIZE;
      renderList();
    });
  });
  container.querySelector<HTMLInputElement>('[data-role="picker-search"]')?.addEventListener('input', (event) => {
    filters.query = (event.currentTarget as HTMLInputElement).value;
    sent = false;
    if (searchDebounce !== null) window.clearTimeout(searchDebounce);
    searchDebounce = window.setTimeout(() => {
      searchDebounce = null;
      visibleLimit = PICKER_PAGE_SIZE;
      renderList();
    }, 250);
  });

  const list = container.querySelector<HTMLElement>('[data-role="picker-list"]')!;
  list.addEventListener('change', (event) => {
    if (!enabled) {
      renderList();
      return;
    }
    const input = event.target as HTMLInputElement;
    const id = input.dataset.select;
    if (!id || input.type !== 'checkbox') return;
    const channel = allChannels.find((item) => item.id === id);
    if (!channel) return;
    if (input.checked && !selected.some((item) => item.id === id)) selected.push(channel);
    if (!input.checked) selected = selected.filter((item) => item.id !== id);
    sent = false;
    pendingSelected = [];
    persist();
    deliver();
    // Update the row in place so keyboard/D-Pad focus is never lost.
    const row = input.closest<HTMLElement>('.picker-item');
    if (row) {
      row.classList.toggle('selected', input.checked);
      const selectedIndex = selected.findIndex((item) => item.id === id);
      const isSelected = selectedIndex >= 0;
      const up = row.querySelector<HTMLButtonElement>('[data-direction="-1"]');
      const down = row.querySelector<HTMLButtonElement>('[data-direction="1"]');
      if (up) up.disabled = !enabled || !isSelected || selectedIndex === 0;
      if (down) down.disabled = !enabled || !isSelected || selectedIndex === selected.length - 1;
    }
  });
  list.addEventListener('click', (event) => {
    if ((event.target as HTMLElement | null)?.closest('[data-role="picker-more"]')) {
      visibleLimit += PICKER_PAGE_SIZE;
      renderList();
      return;
    }
    const playButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-play]');
    if (playButton) {
      if (!enabled) return;
      const channel = allChannels.find((item) => item.id === playButton.dataset.play);
      if (channel) props.onPlay(channel);
      return;
    }
    if (!enabled) return;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-move]');
    if (!button) return;
    const id = button.dataset.move;
    const direction = Number(button.dataset.direction);
    const index = selected.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= selected.length) return;
    [selected[index], selected[target]] = [selected[target], selected[index]];
    sent = false;
    pendingSelected = [];
    persist();
    deliver();
    renderList();
    if (id) list.querySelector<HTMLButtonElement>(`[data-move="${CSS.escape(id)}"][data-direction="${direction}"]`)?.focus();
  });
  container.querySelector('[data-role="send-channels"]')?.addEventListener('click', () => {
    if (!enabled) return;
    deliver();
  });

  const setSelectedChannels = (incoming: SyncChannel[]): void => {
    hasReceivedState = true;
    pendingSelected = incoming.slice(0, 100);
    const byId = new Map(allChannels.map((channel) => [channel.id, channel]));
    // Keep any already-full legacy entries available while the catalog loads.
    for (const channel of pendingSelected) {
      if ('streamUrl' in channel) byId.set(channel.id, channel);
    }
    allChannels = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    selected = pendingSelected
      .map((channel) => {
        if ('streamUrl' in channel) return channel;
        return byId.get(channel.id);
      })
      .filter((channel): channel is LiveChannel => Boolean(channel));
    sent = true;
    visibleLimit = PICKER_PAGE_SIZE;
    // Persist ids immediately; minimal entries may not resolve until the next
    // catalog promise completes.
    saveFavorites(pendingSelected.map((channel) => channel.id));
    renderList();
  };

  const setEnabled = (next: boolean): void => {
    enabled = next;
    // Re-render so move, play, and selection controls all reflect the connection.
    renderList();
  };

  void Promise.all([getRemoteChannels({ limit: 800 }), getRemoteFilterOptions()])
    .then(([channels, options]) => {
      const byId = new Map(channels.map((channel) => [channel.id, channel]));
      for (const channel of selected) byId.set(channel.id, channel);
      allChannels = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
      if (pendingSelected.length > 0) {
        selected = pendingSelected
          .map((channel) => {
            if ('streamUrl' in channel) return channel;
            return byId.get(channel.id);
          })
          .filter((channel): channel is LiveChannel => Boolean(channel));
        pendingSelected = [];
        persist();
      }
      if (!hasReceivedState) {
        const savedIds = loadFavorites();
        const savedById = new Map(allChannels.map((channel) => [channel.id, channel]));
        selected = savedIds
          .map((id) => savedById.get(id))
          .filter((channel): channel is LiveChannel => Boolean(channel))
          .slice(0, 100);
      }
      filterOptions = options;
      fillSelect('country', filterOptions.countries);
      fillSelect('language', filterOptions.languages);
      fillSelect('category', filterOptions.categories);
      loading = false;
      renderList();
    })
    .catch(() => {
      loading = false;
      loadError = true;
      renderList();
    });

  renderList();
  return { setEnabled, setSelectedChannels };
}
