import type { CatalogCategoryId, CatalogItem, CatalogRow } from '../core/catalogBuilder';
import { formatProgrammeTime, getProgrammeSchedule } from '../core/epg';
import { isFeatureEnabled } from '../core/remoteGate';
import { getUniformTileColor } from '../core/tileTheme';
import { getLocale, t } from '../i18n';
import { escapeHtml, setSafeHtml } from './html';
import { focusAndCenter } from './focus';

export type DockItem = CatalogItem;

export interface LibraryModalHandle {
  destroy: () => void;
  navigate: (direction: 'left' | 'right' | 'up' | 'down') => void;
  select: () => void;
}

const ROW_PAGE_SIZE = 40;

const FILTER_PILLS: readonly ('all' | CatalogCategoryId)[] = [
  'all',
  'apps',
  'shortcuts',
  'news',
  'movies',
  'docs',
  'sports',
  'music',
  'kids',
  'world'
];

function getTileVisual(item: CatalogItem): { style: string; html: string; hasBanner: boolean } {
  if (item.kind === 'app' || item.kind === 'web') {
    const app = item.data;
    if (item.kind === 'app' && app.banner) {
      return {
        style: `background: #0d111a;`,
        html: `<img class="tile-banner-img" src="${escapeHtml(app.banner)}" alt="${escapeHtml(app.name)}" loading="lazy" decoding="async" width="320" height="120" />`,
        hasBanner: true
      };
    }
    if (app.svgLogo) {
      return {
        style: `background: ${app.accentColor}; color: ${app.textColor ?? '#FFFFFF'};`,
        html: `<span class="tile-svg-logo">${app.svgLogo}</span>`,
        hasBanner: false
      };
    }
    if (item.kind === 'app' && app.icon) {
      return {
        style: `background: ${app.accentColor}; color: ${app.textColor ?? '#FFFFFF'};`,
        html: `<img class="tile-logo-img" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)}" loading="lazy" decoding="async" width="320" height="120" />`,
        hasBanner: false
      };
    }
    return {
      style: `background: ${app.accentColor}; color: ${app.textColor ?? '#FFFFFF'};`,
      html: `<span class="ag-tile-wordmark">${escapeHtml(app.name)}</span>`,
      hasBanner: false
    };
  }

  const ch = item.data;
  const { bg, isLight } = getUniformTileColor(ch.id);
  const textColor = isLight ? '#14161B' : '#FFFFFF';
  if (ch.logo) {
    return {
      style: `background: ${bg}; color: ${textColor};`,
      html: `<img class="tile-logo-img" src="${escapeHtml(ch.logo)}" alt="${escapeHtml(ch.name)}" loading="lazy" decoding="async" width="320" height="120" /><span class="tile-sub-label">${escapeHtml(ch.name)}</span>`,
      hasBanner: false
    };
  }
  return {
    style: `background: ${bg}; color: ${textColor};`,
    html: `<span class="ag-tile-wordmark">${escapeHtml(ch.name)}</span>`,
    hasBanner: false
  };
}

export function openLibraryModal(
  rowsPromise: Promise<CatalogRow[]>,
  fallbackRows: CatalogRow[],
  onSelect: (item: CatalogItem) => void,
  onClose: () => void,
  initialQuery = '',
  initialFilter: 'all' | CatalogCategoryId = 'all'
): LibraryModalHandle {
  let rows: CatalogRow[] = fallbackRows;
  let activeFilter: 'all' | CatalogCategoryId = initialFilter;
  let query = initialQuery;
  let destroyed = false;
  let previewRequest = 0;
  let searchDebounce: number | null = null;
  let renderGeneration = 0;
  const rowLimits = new Map<string, number>();

  const overlay = document.createElement('div');
  overlay.className = 'library-overlay';
  document.body.appendChild(overlay);

  const updatePreview = (item: CatalogItem | undefined): void => {
    const bar = overlay.querySelector<HTMLElement>('[data-role="catalog-preview"]');
    if (!bar) return;
    if (!item) {
      bar.hidden = true;
      return;
    }
    const req = ++previewRequest;
    bar.hidden = false;
    const country = item.kind === 'channel' && item.data.country ? item.data.country : '';
    setSafeHtml(bar, `
      <span class="catalog-preview-name">${escapeHtml(item.data.name)}</span>
      ${country ? `<span class="catalog-preview-meta">${escapeHtml(country)}</span>` : ''}
      <span class="catalog-preview-show" data-role="preview-show"></span>
    `);
    if (item.kind !== 'channel') return;
    void getProgrammeSchedule(item.data, Date.now(), 2).then((programmes) => {
      if (destroyed || req !== previewRequest || programmes.length === 0) return;
      const showEl = bar.querySelector<HTMLElement>('[data-role="preview-show"]');
      if (!showEl) return;
      const current = programmes[0];
      const next = programmes[1];
      const nextTime = next ? formatProgrammeTime(next, getLocale()) : '';
      showEl.textContent = `${t('epg.current')}: ${current.title}${next ? ` · ${nextTime} ${next.title}` : ''}`;
    });
  };

  const renderTabs = () => {
    const tabsEl = overlay.querySelector<HTMLElement>('[data-role="library-tabs"]');
    if (!tabsEl) return;
    const availableIds = new Set(rows.map((r) => r.id));
    const pills = FILTER_PILLS.filter(
      (pill) =>
        (pill !== 'world' || isFeatureEnabled('worldRow')) &&
        (pill === 'all' || (pill !== 'apps' && pill !== 'shortcuts') || availableIds.has(pill))
    );
    setSafeHtml(tabsEl, pills
      .map(
        (pill) => `
          <button
            type="button"
            class="library-tab ${pill === activeFilter && !query.trim() ? 'active' : ''}"
            data-filter="${pill}"
          >${t(`library.pills.${pill}`)}</button>
        `
      )
      .join(''));
    tabsEl.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter as 'all' | CatalogCategoryId;
        query = '';
        if (searchDebounce !== null) window.clearTimeout(searchDebounce);
        searchDebounce = null;
        rowLimits.clear();
        const input = overlay.querySelector<HTMLInputElement>('[data-role="search"]');
        if (input) input.value = '';
        renderTabs();
        renderRows();
      });
    });
  };

  const bindCatalogDelegates = (body: HTMLElement): void => {
    if (body.dataset.delegated === '1') return;
    body.dataset.delegated = '1';
    body.addEventListener('click', (event) => {
      const moreBtn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-more-row]');
      if (moreBtn) {
        const rowId = moreBtn.dataset.moreRow as CatalogCategoryId;
        rowLimits.set(rowId, (rowLimits.get(rowId) ?? ROW_PAGE_SIZE) + ROW_PAGE_SIZE);
        renderRows();
        return;
      }
      const card = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('.catalog-card');
      if (!card) return;
      const rowId = card.dataset.row as CatalogCategoryId | undefined;
      const idx = Number(card.dataset.idx);
      const item = rowId ? currentRowMap.get(rowId)?.items[idx] : undefined;
      if (item) {
        onClose();
        onSelect(item);
      }
    });
    const previewFrom = (target: EventTarget | null): void => {
      const card = (target as HTMLElement | null)?.closest<HTMLButtonElement>('.catalog-card');
      if (!card) return;
      const rowId = card.dataset.row as CatalogCategoryId | undefined;
      const idx = Number(card.dataset.idx);
      updatePreview(rowId ? currentRowMap.get(rowId)?.items[idx] : undefined);
    };
    body.addEventListener('focusin', (event) => previewFrom(event.target));
    body.addEventListener('mouseover', (event) => previewFrom(event.target));
    body.addEventListener('error', (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !img.classList.contains('tile-logo-img') && !img.classList.contains('tile-banner-img')) return;
      const card = img.closest<HTMLButtonElement>('.catalog-card');
      const rowId = card?.dataset.row as CatalogCategoryId | undefined;
      const item = rowId ? currentRowMap.get(rowId)?.items[Number(card?.dataset.idx)] : undefined;
      if (!item || !card) return;
      card.querySelector('.tile-sub-label')?.remove();
      const fallback = document.createElement('span');
      fallback.className = 'ag-tile-wordmark';
      fallback.textContent = item.data.name;
      img.replaceWith(fallback);
    }, true);
  };

  let currentRowMap = new Map<CatalogCategoryId, CatalogRow>();

  const renderRows = () => {
    const body = overlay.querySelector<HTMLElement>('[data-role="catalog-body"]');
    if (!body) return;
    const generation = ++renderGeneration;
    const focused = document.activeElement as HTMLElement | null;
    const preserveFocus =
      focused?.classList.contains('catalog-card')
        ? { row: focused.dataset.row, idx: focused.dataset.idx, itemId: focused.dataset.itemId }
        : null;
    const searchFocused = focused === searchInput && typeof searchInput?.selectionStart === 'number';
    const selectionStart = searchFocused ? searchInput?.selectionStart ?? 0 : 0;

    const q = query.trim().toLowerCase();
    const isGridView = Boolean(q) || activeFilter !== 'all';
    const visibleRows = rows
      .filter((row) => (q ? true : activeFilter === 'all' || row.id === activeFilter))
      .map((row) => ({
        ...row,
        items: q
          ? row.items.filter((item) => {
              const nameMatch = item.data.name.toLowerCase().includes(q);
              const countryMatch =
                item.kind === 'channel' && item.data.country.toLowerCase().includes(q);
              return nameMatch || countryMatch;
            })
          : row.items
      }))
      .filter((row) => row.items.length > 0);

    if (visibleRows.length === 0) {
      currentRowMap = new Map();
      setSafeHtml(body, `<div class="ag-state-panel"><span>${q ? t('library.noResults') : t('channels.empty')}</span></div>`);
      return;
    }

    currentRowMap = new Map(visibleRows.map((r) => [r.id, r]));
    setSafeHtml(body, visibleRows
      .map(
        (row) => {
          const limit = rowLimits.get(row.id) ?? ROW_PAGE_SIZE;
          const shown = row.items.slice(0, limit);
          return `
          <section class="catalog-row">
            <h3 class="catalog-row-title">${t(row.titleKey)}</h3>
            <div class="catalog-row-track ${isGridView ? 'is-grid' : ''}">
              ${shown
                .map((item, idx) => {
                  const v = getTileVisual(item);
                  return `
                    <button
                      type="button"
                      class="catalog-card ${v.hasBanner ? 'has-banner' : ''}"
                      style="${escapeHtml(v.style)}"
                      data-row="${escapeHtml(row.id)}"
                      data-idx="${idx}"
                      data-item-id="${escapeHtml(item.data.id)}"
                      data-source="${item.kind === 'channel' ? 'iptv' : item.data.source}"
                      aria-label="${escapeHtml(item.data.name)}"
                      title="${escapeHtml(item.data.name)}"
                    >
                      ${v.html}
                    </button>
                  `;
                })
                .join('')}
              ${shown.length < row.items.length ? `<button type="button" class="catalog-more-btn" data-more-row="${escapeHtml(row.id)}">+${row.items.length - shown.length}</button>` : ''}
            </div>
          </section>
        `;
        }
      )
      .join(''));

    bindCatalogDelegates(body);

    if (generation !== renderGeneration) return;
    if (searchFocused) {
      searchInput?.focus();
      try { searchInput?.setSelectionRange(selectionStart, selectionStart); } catch { /* input type may not support selection */ }
    } else if (preserveFocus?.row !== undefined && preserveFocus.idx !== undefined) {
      const next = (preserveFocus.itemId
        ? body.querySelector<HTMLButtonElement>(`[data-item-id="${CSS.escape(preserveFocus.itemId)}"]`)
        : null) ?? body.querySelector<HTMLButtonElement>(
        `.catalog-card[data-row="${CSS.escape(preserveFocus.row)}"][data-idx="${preserveFocus.idx}"]`
      );
      if (next) focusCard(next);
    }
  };

  setSafeHtml(overlay, `
    <div class="library-panel">
      <div class="library-header">
        <h2 class="library-title">${t('library.title')}</h2>
        <input
          type="search"
          class="catalog-search"
          data-role="search"
          placeholder="${t('library.search')}"
          aria-label="${t('library.search')}"
        />
        <button type="button" class="player-back-btn" data-role="close-btn">${t('library.close')}</button>
      </div>
      <div class="library-tabs" data-role="library-tabs" role="tablist"></div>
      <div class="catalog-preview" data-role="catalog-preview" hidden></div>
      <div class="catalog-body" data-role="catalog-body"></div>
    </div>
  `);

  overlay.querySelector('[data-role="close-btn"]')?.addEventListener('click', onClose);

  const searchInput = overlay.querySelector<HTMLInputElement>('[data-role="search"]');
  if (searchInput) searchInput.value = initialQuery;
  searchInput?.addEventListener('input', () => {
    query = searchInput.value;
    renderTabs();
    if (searchDebounce !== null) window.clearTimeout(searchDebounce);
    searchDebounce = window.setTimeout(() => {
      searchDebounce = null;
      rowLimits.clear();
      if (!destroyed) renderRows();
    }, 250);
  });

  renderTabs();
  renderRows();
  if (initialQuery) searchInput?.focus();

  rowsPromise
    .then((loaded) => {
      if (destroyed) return;
      const inSearch = document.activeElement === searchInput;
      rows = loaded;
      renderTabs();
      renderRows();
      if (!inSearch) {
        const firstCard = catalogCards()[0];
        if (firstCard) focusCard(firstCard);
      }
    })
    .catch(() => {
      // Keep fallback rows visible.
    });

  const catalogCards = (): HTMLButtonElement[] =>
    Array.from(overlay.querySelectorAll<HTMLButtonElement>('.catalog-card'));

  const focusCard = (card: HTMLButtonElement): void => {
    overlay.querySelectorAll('.catalog-card.is-focused').forEach((item) => item.classList.remove('is-focused'));
    card.classList.add('is-focused');
    focusAndCenter(card);
  };

  const navigate = (direction: 'left' | 'right' | 'up' | 'down'): void => {
    if (destroyed) return;
    const cards = catalogCards();
    if (cards.length === 0) return;
    const active = document.activeElement as HTMLButtonElement | null;
    const activeIndex = cards.indexOf(active as HTMLButtonElement);
    if (activeIndex < 0) {
      focusCard(cards[0]);
      return;
    }
    const rowContainers = Array.from(overlay.querySelectorAll<HTMLElement>('.catalog-row'));
    const visualRows: HTMLButtonElement[][] = [];
    if (rowContainers.length === 1) {
      // Single CSS grid (filtered or search view): group cards by visual row top offset.
      const rowCards = Array.from(rowContainers[0].querySelectorAll<HTMLButtonElement>('.catalog-card'));
      let currentTop = -1;
      for (const card of rowCards) {
        const top = Math.round(card.offsetTop / 8) * 8;
        if (visualRows.length === 0 || top !== currentTop) {
          visualRows.push([card]);
          currentTop = top;
        } else {
          visualRows[visualRows.length - 1].push(card);
        }
      }
    } else {
      for (const row of rowContainers) {
        const list = Array.from(row.querySelectorAll<HTMLButtonElement>('.catalog-card'));
        if (list.length > 0) visualRows.push(list);
      }
    }
    const rowIndex = visualRows.findIndex((row) => row.includes(cards[activeIndex]));
    const cardIndex = visualRows[rowIndex]?.indexOf(cards[activeIndex]) ?? 0;
    if (direction === 'left' || direction === 'right') {
      const row = visualRows[rowIndex];
      const offset = direction === 'left' ? -1 : 1;
      const target = row?.[Math.max(0, Math.min(row.length - 1, cardIndex + offset))];
      if (target) focusCard(target);
      return;
    }
    const targetRow = visualRows[Math.max(0, Math.min(visualRows.length - 1, rowIndex + (direction === 'up' ? -1 : 1)))];
    if (targetRow?.length) focusCard(targetRow[Math.min(cardIndex, targetRow.length - 1)]);
  };

  const select = (): void => {
    if (destroyed) return;
    const cards = catalogCards();
    const active = cards.find((card) => card === document.activeElement) ?? cards[0];
    active?.click();
  };

  if (!initialQuery) {
    const firstCard = catalogCards()[0];
    if (firstCard) focusCard(firstCard);
  }

  return {
    destroy: () => {
      destroyed = true;
      if (searchDebounce !== null) window.clearTimeout(searchDebounce);
      renderGeneration++;
      overlay.remove();
    },
    navigate,
    select
  };
}
