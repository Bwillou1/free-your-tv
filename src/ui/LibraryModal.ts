import type { CatalogCategoryId, CatalogItem, CatalogRow } from '../core/catalogBuilder';
import { getUniformTileColor } from '../core/tileTheme';
import { t } from '../i18n';

export type DockItem = CatalogItem;

export interface LibraryModalHandle {
  destroy: () => void;
}

const FILTER_PILLS: readonly ('all' | CatalogCategoryId)[] = [
  'all',
  'apps',
  'news',
  'movies',
  'docs',
  'sports',
  'music',
  'kids',
  'world'
];

function getTileVisual(item: CatalogItem): { style: string; html: string; hasBanner: boolean } {
  if (item.kind === 'app') {
    const app = item.data;
    if (app.banner) {
      return {
        style: `background: #0d111a;`,
        html: `<img class="tile-banner-img" src="${app.banner}" alt="${app.name}" loading="lazy" />`,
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
    if (app.icon) {
      return {
        style: `background: ${app.accentColor}; color: ${app.textColor ?? '#FFFFFF'};`,
        html: `<img class="tile-logo-img" src="${app.icon}" alt="${app.name}" loading="lazy" />`,
        hasBanner: false
      };
    }
    return {
      style: `background: ${app.accentColor}; color: ${app.textColor ?? '#FFFFFF'};`,
      html: `<span class="ag-tile-wordmark">${app.name}</span>`,
      hasBanner: false
    };
  }

  const ch = item.data;
  const { bg, isLight } = getUniformTileColor(ch.id);
  const textColor = isLight ? '#14161B' : '#FFFFFF';
  if (ch.logo) {
    return {
      style: `background: ${bg}; color: ${textColor};`,
      html: `<img class="tile-logo-img" src="${ch.logo}" alt="${ch.name}" loading="lazy" />`,
      hasBanner: false
    };
  }
  return {
    style: `background: ${bg}; color: ${textColor};`,
    html: `<span class="ag-tile-wordmark">${ch.name}</span>`,
    hasBanner: false
  };
}

export function openLibraryModal(
  rowsPromise: Promise<CatalogRow[]>,
  fallbackRows: CatalogRow[],
  onSelect: (item: CatalogItem) => void,
  onClose: () => void
): LibraryModalHandle {
  let rows: CatalogRow[] = fallbackRows;
  let activeFilter: 'all' | CatalogCategoryId = 'all';
  let query = '';
  let destroyed = false;

  const overlay = document.createElement('div');
  overlay.className = 'library-overlay';
  document.body.appendChild(overlay);

  const renderRows = () => {
    const body = overlay.querySelector<HTMLElement>('[data-role="catalog-body"]');
    if (!body) return;

    const q = query.trim().toLowerCase();
    const visibleRows = rows
      .filter((row) => activeFilter === 'all' || row.id === activeFilter)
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
      body.innerHTML = `<div class="ag-state-panel"><span>${t('channels.empty')}</span></div>`;
      return;
    }

    body.innerHTML = visibleRows
      .map(
        (row) => `
          <section class="catalog-row">
            <h3 class="catalog-row-title">${t(row.titleKey)}</h3>
            <div class="catalog-row-track">
              ${row.items
                .map((item, idx) => {
                  const v = getTileVisual(item);
                  return `
                    <button
                      type="button"
                      class="catalog-card ${v.hasBanner ? 'has-banner' : ''}"
                      style="${v.style}"
                      data-row="${row.id}"
                      data-idx="${idx}"
                      title="${item.data.name}"
                    >
                      ${v.html}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </section>
        `
      )
      .join('');

    const rowMap = new Map(visibleRows.map((r) => [r.id, r]));

    body.querySelectorAll<HTMLImageElement>('.catalog-card img').forEach((img) => {
      img.addEventListener('error', () => {
        const card = img.closest<HTMLButtonElement>('.catalog-card');
        const rId = card?.dataset.row as CatalogCategoryId | undefined;
        const idx = Number(card?.dataset.idx ?? -1);
        const item = rId ? rowMap.get(rId)?.items[idx] : undefined;
        if (item) {
          const fallback = document.createElement('span');
          fallback.className = 'ag-tile-wordmark';
          fallback.textContent = item.data.name;
          img.replaceWith(fallback);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('.catalog-card').forEach((card) => {
      const rId = card.dataset.row as CatalogCategoryId;
      const idx = Number(card.dataset.idx);
      card.addEventListener('click', () => {
        const item = rowMap.get(rId)?.items[idx];
        if (item) {
          onClose();
          onSelect(item);
        }
      });
    });
  };

  overlay.innerHTML = `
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
      <div class="library-tabs" role="tablist">
        ${FILTER_PILLS.map(
          (pill) => `
            <button
              type="button"
              class="library-tab ${pill === activeFilter ? 'active' : ''}"
              data-filter="${pill}"
            >${t(`library.pills.${pill}`)}</button>
          `
        ).join('')}
      </div>
      <div class="catalog-body" data-role="catalog-body"></div>
    </div>
  `;

  overlay.querySelector('[data-role="close-btn"]')?.addEventListener('click', onClose);

  const searchInput = overlay.querySelector<HTMLInputElement>('[data-role="search"]');
  searchInput?.addEventListener('input', () => {
    query = searchInput.value;
    renderRows();
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter as 'all' | CatalogCategoryId;
      overlay.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderRows();
    });
  });

  renderRows();

  rowsPromise
    .then((loaded) => {
      if (destroyed) return;
      rows = loaded;
      renderRows();
    })
    .catch(() => {
      // Keep fallback rows visible.
    });

  return {
    destroy: () => {
      destroyed = true;
      overlay.remove();
    }
  };
}
