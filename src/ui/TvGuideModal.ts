import { getAllLiveChannels, type LiveChannel } from '../core/iptvApi';
import { formatProgrammeTime, getProgrammeSchedule, type Programme } from '../core/epg';
import { isFeatureEnabled } from '../core/remoteGate';
import { playHlsStream, type PlayerController } from '../player/hlsPlayer';
import { wasRecentlyChecked } from '../streams/streamGuard';
import { getLocale, t } from '../i18n';
import { escapeHtml, setSafeHtml } from './html';
import { focusElement } from './focus';

export interface TvGuideModalHandle {
  destroy: () => void;
  navigate: (direction: 'left' | 'right' | 'up' | 'down') => void;
  select: () => void;
}

export interface TvGuideModalProps {
  channels: LiveChannel[];
  allChannelsPromise?: Promise<LiveChannel[]>;
  pinnedIds: ReadonlySet<string>;
  onSelectChannel: (channel: LiveChannel) => void;
  onOpenCatalog: () => void;
  onClose: () => void;
}

type GuideFilter = 'all' | 'favorites' | 'news' | 'general' | 'movies' | 'docs' | 'sports' | 'music' | 'kids' | 'world';

const SIDEBAR_FILTERS: readonly { id: GuideFilter; labelKey: string }[] = [
  { id: 'all', labelKey: 'library.pills.all' },
  { id: 'favorites', labelKey: 'epg.current' },
  { id: 'news', labelKey: 'library.pills.news' },
  { id: 'general', labelKey: 'library.pills.all' },
  { id: 'movies', labelKey: 'library.pills.movies' },
  { id: 'docs', labelKey: 'library.pills.docs' },
  { id: 'sports', labelKey: 'library.pills.sports' },
  { id: 'music', labelKey: 'library.pills.music' },
  { id: 'kids', labelKey: 'library.pills.kids' },
  { id: 'world', labelKey: 'library.pills.world' }
];

const WINDOW_MINUTES = 120;
const SLOT_COUNT = 4;

function getWindowStartMs(now = Date.now()): number {
  const date = new Date(now);
  date.setSeconds(0, 0);
  date.setMinutes(date.getMinutes() < 30 ? 0 : 30);
  return date.getTime();
}

function formatClockTime(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(ms);
  } catch {
    return '';
  }
}

function filterLabel(filter: GuideFilter): string {
  if (filter === 'favorites') {
    const loc = getLocale();
    if (loc === 'fr') return 'Favoris';
    if (loc === 'es') return 'Favoritos';
    if (loc === 'de') return 'Favoriten';
    return 'Favorites';
  }
  if (filter === 'general') {
    const loc = getLocale();
    if (loc === 'fr') return 'Généraliste';
    if (loc === 'es') return 'General';
    if (loc === 'de') return 'Allgemein';
    return 'General';
  }
  if (filter === 'all') {
    const loc = getLocale();
    if (loc === 'fr') return 'Toutes les chaînes';
    if (loc === 'es') return 'Todos los canales';
    if (loc === 'de') return 'Alle Sender';
    return 'All Channels';
  }
  const entry = SIDEBAR_FILTERS.find((item) => item.id === filter);
  return entry ? t(entry.labelKey) : filter;
}

const MOVIE_NAME_RE = /\b(cin[eé]ma|movies?|films?|tcm|noovo\s*cin[eé]ma)\b/i;

function matchesFilter(
  channel: LiveChannel,
  filter: GuideFilter,
  pinnedIds: ReadonlySet<string>
): boolean {
  if (filter === 'all' || filter === 'world') return true;
  if (filter === 'favorites') return pinnedIds.has(channel.id);
  const cats = (channel.categories ?? []).map((c) => c.toLowerCase());
  const isMovieByName = MOVIE_NAME_RE.test(channel.name);
  if (filter === 'news') return cats.some((c) => ['news', 'weather', 'business'].includes(c));
  if (filter === 'movies') return cats.some((c) => ['movies', 'series'].includes(c)) || isMovieByName;
  if (filter === 'general') return cats.some((c) => ['general', 'entertainment', 'public'].includes(c)) && !isMovieByName;
  if (filter === 'docs') return cats.some((c) => ['documentary', 'science', 'education', 'culture'].includes(c));
  if (filter === 'sports') return cats.some((c) => ['sports', 'outdoor'].includes(c));
  if (filter === 'music') {
    return cats.some((c) => ['music', 'classic'].includes(c)) || /\b(stingray|qello|radio|jazz|rock|hits|karaoke|pop)\b/i.test(channel.name);
  }
  if (filter === 'kids') return cats.some((c) => ['kids', 'family', 'animation'].includes(c));
  return true;
}

export function openTvGuideModal(props: TvGuideModalProps): TvGuideModalHandle {
  const { allChannelsPromise, pinnedIds, onSelectChannel, onOpenCatalog, onClose } = props;
  let channels = [...props.channels];
  const locale = getLocale();
  const windowStart = getWindowStartMs();
  const windowEnd = windowStart + WINDOW_MINUTES * 60_000;
  const nowPct = Math.max(0, Math.min(100, ((Date.now() - windowStart) / (windowEnd - windowStart)) * 100));

  let activeFilter: GuideFilter = 'all';
  let focusZone: 'grid' | 'sidebar' = 'grid';
  let focusedFilterIdx = 0;
  let focusedChannelIdx = 0;
  let destroyed = false;
  let worldLoaded = false;
  let worldChannels: LiveChannel[] = [];
  let worldLimit = 150;
  let previewPlayer: PlayerController | null = null;
  let previewTimer: number | null = null;
  let previewChannelId: string | null = null;
  const scheduleMap = new Map<string, Programme[]>();

  const stopPreview = (): void => {
    if (previewTimer !== null) {
      window.clearTimeout(previewTimer);
      previewTimer = null;
    }
    previewPlayer?.destroy();
    previewPlayer = null;
    previewChannelId = null;
  };

  const overlay = document.createElement('div');
  overlay.className = 'tvguide-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', t('epg.title'));
  document.body.appendChild(overlay);

  const visibleChannels = (): LiveChannel[] => {
    if (activeFilter === 'world' && isFeatureEnabled('worldRow')) {
      return worldChannels.length > 0 ? worldChannels.slice(0, worldLimit) : channels;
    }
    return channels.filter((ch) => matchesFilter(ch, activeFilter === 'world' ? 'all' : activeFilter, pinnedIds));
  };

  const renderPreview = (channel: LiveChannel | undefined): void => {
    const preview = overlay.querySelector<HTMLElement>('[data-role="guide-preview"]');
    if (!preview) return;
    if (!channel) {
      setSafeHtml(preview, `<div class="tvguide-preview-empty">${t('epg.noData')}</div>`);
      return;
    }
    const progs = scheduleMap.get(channel.id) ?? [];
    const current = progs[0];
    const timeRange = current
      ? `${formatProgrammeTime(current, locale)} - ${formatClockTime(current.stop, locale)}`
      : '';
    const desc = current?.description?.trim() ?? '';
    const existingSameChannel =
      previewChannelId === channel.id && Boolean(preview.querySelector('[data-role="guide-video"]'));
    if (existingSameChannel) {
      const infoEl = preview.querySelector<HTMLElement>('.tvguide-preview-info');
      if (infoEl) {
        setSafeHtml(infoEl, `
          <div class="tvguide-preview-title">${escapeHtml(current?.title ?? channel.name)}</div>
          <div class="tvguide-preview-meta">
            ${timeRange ? `<span>${escapeHtml(timeRange)}</span>` : ''}
            <span class="tvguide-badge-live">${t('hero.live')}</span>
            <span class="tvguide-badge-outline">${escapeHtml(channel.name)}</span>
            ${channel.country ? `<span class="tvguide-badge-outline">${escapeHtml(channel.country)}</span>` : ''}
          </div>
          ${desc ? `<p class="tvguide-preview-desc">${escapeHtml(desc)}</p>` : ''}
        `);
      }
      return;
    }

    stopPreview();
    previewChannelId = channel.id;
    setSafeHtml(preview, `
        <div class="tvguide-preview-art">
        ${channel.logo
          ? `<img class="tvguide-preview-logo" src="${escapeHtml(channel.logo)}" alt="${escapeHtml(channel.name)}" />`
          : ''}
        <span class="tvguide-preview-fallback" ${channel.logo ? 'hidden' : ''}>${escapeHtml(channel.name)}</span>
        <video class="tvguide-preview-video" data-role="guide-video" muted playsinline aria-hidden="true"></video>
      </div>
      <div class="tvguide-preview-info">
        <div class="tvguide-preview-title">${escapeHtml(current?.title ?? channel.name)}</div>
        <div class="tvguide-preview-meta">
          ${timeRange ? `<span>${escapeHtml(timeRange)}</span>` : ''}
          <span class="tvguide-badge-live">${t('hero.live')}</span>
          <span class="tvguide-badge-outline">${escapeHtml(channel.name)}</span>
          ${channel.country ? `<span class="tvguide-badge-outline">${escapeHtml(channel.country)}</span>` : ''}
        </div>
        ${desc ? `<p class="tvguide-preview-desc">${escapeHtml(desc)}</p>` : ''}
      </div>
      <div class="tvguide-preview-clock">${formatClockTime(Date.now(), locale)}</div>
    `);

    const previewLogo = preview.querySelector<HTMLImageElement>('.tvguide-preview-logo');
    const previewFallback = preview.querySelector<HTMLElement>('.tvguide-preview-fallback');
    if (previewLogo) {
      previewLogo.addEventListener('error', () => {
        previewLogo.hidden = true;
        if (previewFallback) previewFallback.hidden = false;
      });
    }
    const isLiteTv =
      document.documentElement.classList.contains('platform-tizen') ||
      document.documentElement.classList.contains('platform-webos') ||
      document.documentElement.classList.contains('platform-androidtv');
    const videoEl = preview.querySelector<HTMLVideoElement>('[data-role="guide-video"]');
    if (videoEl && !isLiteTv) {
      previewTimer = window.setTimeout(() => {
        if (destroyed || previewChannelId !== channel.id) return;
        previewPlayer = playHlsStream(
          videoEl,
          channel.streamUrl,
          {
            onReady: () => videoEl.classList.add('is-live'),
            onError: () => videoEl.classList.remove('is-live'),
            preview: true,
            skipPreflight: wasRecentlyChecked(channel.streamUrl)
          },
          channel
        );
      }, 450);
    }
  };

  const buildRowSlotsHtml = (channel: LiveChannel, isRowFocused: boolean): string => {
    const progs = scheduleMap.get(channel.id) ?? [];
    const inWindow = progs.filter((p) => p.stop > windowStart && p.start < windowEnd);
    if (inWindow.length === 0) {
      return `
        <button type="button" class="tvguide-slot ${isRowFocused ? 'is-active' : ''}" data-left="0" data-width="100" data-channel-id="${escapeHtml(channel.id)}">
          <span class="tvguide-slot-title">${escapeHtml(channel.name)}</span>
        </button>
      `;
    }
    return inWindow
      .map((prog, pIdx) => {
        const clampedStart = Math.max(windowStart, prog.start);
        const clampedStop = Math.min(windowEnd, prog.stop);
        const left = ((clampedStart - windowStart) / (windowEnd - windowStart)) * 100;
        const width = Math.max(2, ((clampedStop - clampedStart) / (windowEnd - windowStart)) * 100);
        const active = isRowFocused && pIdx === 0;
        return `
          <button
            type="button"
            class="tvguide-slot ${active ? 'is-active' : ''}"
            data-left="${left.toFixed(2)}"
            data-width="${width.toFixed(2)}"
            data-channel-id="${escapeHtml(channel.id)}"
            title="${escapeHtml(prog.title)}"
          >
            <span class="tvguide-slot-title">${escapeHtml(prog.title)}</span>
          </button>
        `;
      })
      .join('');
  };

  const WINDOW_SIZE = 20;
  let windowOffset = 0;

  const applyPositions = (scope: ParentNode): void => {
    scope.querySelectorAll<HTMLElement>('[data-left]').forEach((el) => {
      const leftVal = Number(el.dataset.left);
      if (Number.isFinite(leftVal)) el.style.left = `${leftVal}%`;
      if (el.dataset.width !== undefined) {
        const widthVal = Number(el.dataset.width);
        if (Number.isFinite(widthVal)) el.style.width = `${widthVal}%`;
      }
    });
  };

  const buildRowElement = (
    channel: LiveChannel,
    idx: number,
    isFocused: boolean,
    list: LiveChannel[],
    rowsEl: HTMLElement
  ): HTMLElement => {
    const wrapper = document.createElement('div');
    setSafeHtml(
      wrapper,
      `<div class="tvguide-row ${isFocused ? 'is-focused' : ''}" data-row-idx="${idx}">
        <div class="tvguide-channel-cell">
          ${channel.logo
            ? `<img class="tvguide-row-logo" src="${escapeHtml(channel.logo)}" alt="${escapeHtml(channel.name)}" loading="lazy" />`
            : ''}
          <span class="tvguide-row-fallback" ${channel.logo ? 'hidden' : ''}>${escapeHtml(channel.name)}</span>
        </div>
        <div class="tvguide-slots-track">
          <div class="tvguide-now-line" data-left="${nowPct.toFixed(2)}" aria-hidden="true"></div>
          ${buildRowSlotsHtml(channel, isFocused)}
        </div>
      </div>`
    );
    const rowEl = wrapper.firstElementChild as HTMLElement;
    const rowLogo = rowEl.querySelector<HTMLImageElement>('.tvguide-row-logo');
    const rowFallback = rowEl.querySelector<HTMLElement>('.tvguide-row-fallback');
    if (rowLogo) {
      rowLogo.addEventListener('error', () => {
        rowLogo.hidden = true;
        if (rowFallback) rowFallback.hidden = false;
      });
    }
    applyPositions(rowEl);
    rowEl.querySelectorAll<HTMLButtonElement>('.tvguide-slot').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        if (idx !== focusedChannelIdx) {
          focusedChannelIdx = idx;
          rowsEl.querySelectorAll('.tvguide-row.is-focused').forEach((r) => r.classList.remove('is-focused'));
          rowsEl.querySelectorAll('.tvguide-slot.is-active').forEach((s) => s.classList.remove('is-active'));
          rowEl.classList.add('is-focused');
          btn.classList.add('is-active');
          renderPreview(list[idx]);
        }
      });
      btn.addEventListener('click', () => {
        onClose();
        onSelectChannel(channel);
      });
    });
    return rowEl;
  };

  const renderGrid = (): void => {
    const rowsEl = overlay.querySelector<HTMLElement>('[data-role="guide-rows"]');
    if (!rowsEl) return;
    const list = visibleChannels();
    if (focusedChannelIdx >= list.length) focusedChannelIdx = Math.max(0, list.length - 1);

    if (list.length === 0) {
      windowOffset = 0;
      setSafeHtml(rowsEl, `<div class="tvguide-empty">${t('library.noResults')}</div>`);
      renderPreview(undefined);
      return;
    }

    const maxOffset = Math.max(0, list.length - WINDOW_SIZE);
    if (focusedChannelIdx < windowOffset) {
      windowOffset = focusedChannelIdx;
    } else if (focusedChannelIdx >= windowOffset + WINDOW_SIZE) {
      windowOffset = focusedChannelIdx - WINDOW_SIZE + 1;
    }
    windowOffset = Math.max(0, Math.min(maxOffset, windowOffset));

    const end = Math.min(list.length, windowOffset + WINDOW_SIZE);
    rowsEl.replaceChildren();
    const frag = document.createDocumentFragment();
    for (let i = windowOffset; i < end; i += 1) {
      frag.appendChild(buildRowElement(list[i], i, i === focusedChannelIdx, list, rowsEl));
    }
    rowsEl.appendChild(frag);
    renderPreview(list[focusedChannelIdx]);
  };

  const visibleFilters = (): readonly { id: GuideFilter; labelKey: string }[] =>
    isFeatureEnabled('worldRow')
      ? SIDEBAR_FILTERS
      : SIDEBAR_FILTERS.filter((item) => item.id !== 'world');

  const applyFilter = (nextFilter: GuideFilter): void => {
    activeFilter = nextFilter;
    const filters = visibleFilters();
    const idx = filters.findIndex((item) => item.id === nextFilter);
    if (idx >= 0) focusedFilterIdx = idx;
    focusedChannelIdx = 0;
    windowOffset = 0;
    renderSidebar();
    renderGrid();
    focusElement(overlay);
    if (activeFilter === 'world' && isFeatureEnabled('worldRow') && !worldLoaded) {
      worldLoaded = true;
      void getAllLiveChannels()
        .then((all) => {
          if (destroyed) return;
          worldChannels = [...all].sort(
            (a, b) =>
              Number(Boolean(b.logo)) - Number(Boolean(a.logo)) ||
              a.country.localeCompare(b.country) ||
              a.name.localeCompare(b.name)
          );
          if (activeFilter === 'world') renderGrid();
        })
        .catch(() => {
          worldLoaded = false;
        });
    }
  };

  const renderSidebar = (): void => {
    const sidebar = overlay.querySelector<HTMLElement>('[data-role="guide-sidebar"]');
    if (!sidebar) return;
    const filters = visibleFilters();
    setSafeHtml(sidebar, filters.map(
      (item, idx) => `
        <button type="button" class="tvguide-filter-btn ${item.id === activeFilter ? 'active' : ''} ${focusZone === 'sidebar' && idx === focusedFilterIdx ? 'is-focused' : ''}" data-filter="${item.id}">
          ${escapeHtml(filterLabel(item.id))}
        </button>
      `
    ).join(''));
    sidebar.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        focusZone = 'sidebar';
        applyFilter(btn.dataset.filter as GuideFilter);
      });
    });
  };

  const timeLabels = Array.from({ length: SLOT_COUNT }, (_, idx) =>
    formatClockTime(windowStart + idx * 30 * 60_000, locale)
  );
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' }).format(windowStart);

  setSafeHtml(overlay, `
    <div class="tvguide-shell">
      <div class="tvguide-top-actions">
        <button type="button" class="player-back-btn" data-role="guide-close">${t('library.close')}</button>
        <button type="button" class="player-back-btn" data-role="guide-catalog">${t('library.title')}</button>
      </div>
      <div class="tvguide-preview" data-role="guide-preview"></div>
      <div class="tvguide-body">
        <aside class="tvguide-sidebar" data-role="guide-sidebar"></aside>
        <div class="tvguide-grid-wrap">
          <div class="tvguide-time-header">
            <div class="tvguide-date-cell">${escapeHtml(dateLabel)}</div>
            <div class="tvguide-time-slots">
              ${timeLabels.map((label) => `<span>${escapeHtml(label)}</span>`).join('')}
              <div class="tvguide-now-marker" data-left="${nowPct.toFixed(2)}" aria-hidden="true"></div>
            </div>
          </div>
          <div class="tvguide-rows" data-role="guide-rows"></div>
        </div>
      </div>
    </div>
  `);

  const markerEl = overlay.querySelector<HTMLElement>('.tvguide-now-marker[data-left]');
  if (markerEl) {
    const mLeft = Number(markerEl.dataset.left);
    if (Number.isFinite(mLeft)) markerEl.style.left = `${mLeft}%`;
  }

  overlay.querySelector('[data-role="guide-close"]')?.addEventListener('click', onClose);
  overlay.querySelector('[data-role="guide-catalog"]')?.addEventListener('click', () => {
    onClose();
    onOpenCatalog();
  });

  renderSidebar();
  renderGrid();

  // Load real epg.pw schedules in the background and update rows smoothly.
  const loadSchedulesFor = (list: LiveChannel[]): void => {
    const isLiteTv =
      document.documentElement.classList.contains('platform-tizen') ||
      document.documentElement.classList.contains('platform-webos') ||
      document.documentElement.classList.contains('platform-androidtv');
    const batch = isLiteTv
      ? list.slice(windowOffset, windowOffset + 12)
      : list.slice(0, 80);
    void Promise.all(
      batch.map(async (channel) => {
        if (scheduleMap.has(channel.id)) return;
        const progs = await getProgrammeSchedule(channel, Date.now(), 8).catch(() => [] as Programme[]);
        if (destroyed) return;
        scheduleMap.set(channel.id, progs);
      })
    ).then(() => {
      if (!destroyed) renderGrid();
    });
  };
  loadSchedulesFor(channels);

  // Merge the full country pool (iptv-org + Pluto TV + Samsung TV Plus) into the Guide
  // so categories like Cinema, Sports, Music, Kids, and Docs are richly populated.
  if (allChannelsPromise) {
    void allChannelsPromise
      .then((extra) => {
        if (destroyed || extra.length === 0) return;
        const seen = new Set(channels.map((c) => c.id));
        const merged = [...channels];
        for (const ch of extra) {
          if (seen.has(ch.id)) continue;
          seen.add(ch.id);
          merged.push(ch);
        }
        channels = merged;
        renderGrid();
        loadSchedulesFor(channels);
      })
      .catch(() => {
        // Keep initial active channels visible.
      });
  }

  const updateActiveRow = (nextIdx: number, list: LiveChannel[]): void => {
    const rowsEl = overlay.querySelector<HTMLElement>('[data-role="guide-rows"]');
    if (!rowsEl) return;

    const prevFocused = focusedChannelIdx;
    focusedChannelIdx = nextIdx;

    // Sliding window of WINDOW_SIZE rows: add 1 / remove 1 when scrolling past window bounds.
    if (nextIdx > prevFocused && nextIdx >= windowOffset + WINDOW_SIZE && list.length > WINDOW_SIZE) {
      while (nextIdx >= windowOffset + WINDOW_SIZE) {
        const addIdx = windowOffset + WINDOW_SIZE;
        if (addIdx >= list.length) break;
        rowsEl.firstElementChild?.remove();
        windowOffset += 1;
        rowsEl.appendChild(buildRowElement(list[addIdx], addIdx, addIdx === nextIdx, list, rowsEl));
      }
    } else if (nextIdx < prevFocused && nextIdx < windowOffset && list.length > WINDOW_SIZE) {
      while (nextIdx < windowOffset) {
        windowOffset -= 1;
        rowsEl.lastElementChild?.remove();
        rowsEl.prepend(buildRowElement(list[windowOffset], windowOffset, windowOffset === nextIdx, list, rowsEl));
      }
    }

    rowsEl.querySelectorAll('.tvguide-row.is-focused').forEach((r) => r.classList.remove('is-focused'));
    rowsEl.querySelectorAll('.tvguide-slot.is-active').forEach((s) => s.classList.remove('is-active'));
    const activeRow = rowsEl.querySelector<HTMLElement>(`.tvguide-row[data-row-idx="${focusedChannelIdx}"]`);
    if (activeRow) {
      activeRow.classList.add('is-focused');
      activeRow.querySelector<HTMLElement>('.tvguide-slot')?.classList.add('is-active');
      activeRow.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
    renderPreview(list[focusedChannelIdx]);
  };

  const navigate = (direction: 'left' | 'right' | 'up' | 'down'): void => {
    if (destroyed) return;
    const filters = visibleFilters();
    if (direction === 'left' && focusZone === 'grid') {
      focusZone = 'sidebar';
      const activeIdx = filters.findIndex((item) => item.id === activeFilter);
      focusedFilterIdx = activeIdx >= 0 ? activeIdx : 0;
      renderSidebar();
      const activeBtn = overlay.querySelector<HTMLElement>('.tvguide-filter-btn.is-focused');
      activeBtn?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      return;
    }
    if (direction === 'right' && focusZone === 'sidebar') {
      focusZone = 'grid';
      renderSidebar();
      return;
    }
    if (focusZone === 'sidebar') {
      if (direction === 'down' || direction === 'up') {
        const nextIdx = Math.max(0, Math.min(filters.length - 1, focusedFilterIdx + (direction === 'down' ? 1 : -1)));
        if (nextIdx !== focusedFilterIdx) {
          focusedFilterIdx = nextIdx;
          applyFilter(filters[focusedFilterIdx].id);
          const activeBtn = overlay.querySelector<HTMLElement>('.tvguide-filter-btn.is-focused');
          activeBtn?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
        }
      }
      return;
    }
    const list = visibleChannels();
    if (list.length === 0) return;
    if (direction === 'down' || direction === 'up') {
      const next = Math.max(0, Math.min(list.length - 1, focusedChannelIdx + (direction === 'down' ? 1 : -1)));
      if (next !== focusedChannelIdx) {
        updateActiveRow(next, list);
      }
    }
  };

  const select = (): void => {
    if (focusZone === 'sidebar') {
      focusZone = 'grid';
      renderSidebar();
      return;
    }
    const ch = visibleChannels()[focusedChannelIdx];
    if (ch) {
      onClose();
      onSelectChannel(ch);
    }
  };

  overlay.tabIndex = -1;
  focusElement(overlay);

  return {
    destroy: () => {
      destroyed = true;
      stopPreview();
      overlay.remove();
    },
    navigate,
    select
  };
}
