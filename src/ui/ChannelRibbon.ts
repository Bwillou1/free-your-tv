import { getUniformTileColor } from '../core/tileTheme';
import type { DockItem } from './LibraryModal';
import { t } from '../i18n';

export type FeedStatus = 'loading' | 'verifying' | 'ready' | 'empty' | 'error';

export interface RibbonProps {
  items: DockItem[];
  focusedIndex: number;
  status: FeedStatus;
  onFocusIndex: (index: number) => void;
  onSelect: (item: DockItem) => void;
  onRetry: () => void;
}

function buildTileStyleAndHtml(item: DockItem): { style: string; html: string; hasBanner: boolean } {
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

export function renderChannelRibbon(container: HTMLElement, props: RibbonProps): void {
  const { items, focusedIndex, status, onFocusIndex, onSelect, onRetry } = props;
  const selected = items[focusedIndex] ?? null;

  const captionHtml = selected
    ? `<div class="ag-active-caption"><span class="ag-active-name">${selected.data.name}</span></div>`
    : `<div class="ag-active-caption"></div>`;

  if (status === 'error' && items.length === 0) {
    container.innerHTML = `
      <section class="ag-bottom-zone">
        ${captionHtml}
        <div class="ag-dock">
          <div class="ag-state-panel">
            <span>${t('channels.error')}</span>
            <button type="button" class="retry-btn" data-role="retry-btn">${t('channels.retry')}</button>
          </div>
        </div>
      </section>
    `;
    container.querySelector('[data-role="retry-btn"]')?.addEventListener('click', onRetry);
    return;
  }

  if (items.length === 0 && (status === 'loading' || status === 'verifying')) {
    const label = status === 'loading' ? t('channels.loading') : t('channels.verifying');
    container.innerHTML = `
      <section class="ag-bottom-zone">
        ${captionHtml}
        <div class="ag-dock">
          <div class="ag-state-panel">
            <span class="spinner" aria-hidden="true"></span>
            <span>${label}</span>
          </div>
        </div>
      </section>
    `;
    return;
  }

  container.innerHTML = `
    <section class="ag-bottom-zone">
      ${captionHtml}
      <div class="ag-dock">
        <div class="ag-dock-track" data-role="track">
          ${items
            .map((item, idx) => {
              const isFocused = idx === focusedIndex;
              const v = buildTileStyleAndHtml(item);
              return `
                <button
                  type="button"
                  class="ag-tile ${isFocused ? 'focused' : ''} ${v.hasBanner ? 'has-banner' : ''}"
                  style="${v.style}"
                  data-index="${idx}"
                  aria-label="${item.data.name}"
                  title="${item.data.name}"
                >
                  ${v.html}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    </section>
  `;

  container.querySelectorAll<HTMLImageElement>('.ag-tile img').forEach((img) => {
    img.addEventListener('error', () => {
      const card = img.closest<HTMLButtonElement>('.ag-tile');
      const idx = Number(card?.dataset.index ?? -1);
      const item = items[idx];
      if (item) {
        const fallback = document.createElement('span');
        fallback.className = 'ag-tile-wordmark';
        fallback.textContent = item.data.name;
        img.replaceWith(fallback);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('.ag-tile').forEach((card) => {
    const idx = Number(card.dataset.index);
    card.addEventListener('mouseenter', () => onFocusIndex(idx));
    card.addEventListener('click', () => onSelect(items[idx]));
  });

  const activeCard = container.querySelector<HTMLButtonElement>('.ag-tile.focused');
  activeCard?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}
