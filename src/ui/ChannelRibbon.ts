import { getUniformTileColor } from '../core/tileTheme';
import type { DockItem } from './LibraryModal';
import { t } from '../i18n';
import { escapeHtml, setSafeHtml } from './html';
import { focusAndCenter, focusElement, scrollElementIntoView } from './focus';

export type FeedStatus = 'loading' | 'verifying' | 'ready' | 'empty' | 'error';

export interface RibbonProps {
  items: DockItem[];
  focusedIndex: number;
  status: FeedStatus;
  pinnedIds?: ReadonlySet<string>;
  onTogglePin?: (channelId: string) => void;
  onFocusIndex: (index: number) => void;
  onSelect: (item: DockItem) => void;
  onRetry: () => void;
}

function buildTileStyleAndHtml(item: DockItem): { style: string; html: string; hasBanner: boolean } {
  if (item.kind === 'app' || item.kind === 'web') {
    const app = item.data;
    if (item.kind === 'app' && app.banner) {
      return {
        style: `background: #0d111a;`,
        html: `<img class="tile-banner-img" src="${escapeHtml(app.banner)}" alt="${escapeHtml(app.name)}" loading="lazy" />`,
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
        html: `<img class="tile-logo-img" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)}" loading="lazy" />`,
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
      html: `<img class="tile-logo-img" src="${escapeHtml(ch.logo)}" alt="${escapeHtml(ch.name)}" loading="lazy" /><span class="tile-sub-label">${escapeHtml(ch.name)}</span>`,
      hasBanner: false
    };
  }
  return {
    style: `background: ${bg}; color: ${textColor};`,
    html: `<span class="ag-tile-wordmark">${escapeHtml(ch.name)}</span>`,
    hasBanner: false
  };
}

export function renderChannelRibbon(container: HTMLElement, props: RibbonProps): void {
  const { items, focusedIndex, status, pinnedIds, onTogglePin, onFocusIndex, onSelect, onRetry } = props;
  const hadFocus =
    container.contains(document.activeElement) &&
    (document.activeElement as HTMLElement | null)?.classList.contains('ag-tile') === true;
  const previousTrack = container.querySelector<HTMLElement>('[data-role="track"]');
  const previousScrollLeft = previousTrack?.scrollLeft ?? null;
  const previousFocusedIndex = container
    .querySelector<HTMLElement>('.ag-tile.focused')
    ?.dataset.index;
  const selected = items[focusedIndex] ?? null;

  const captionHtml = selected
    ? `<div class="ag-active-caption"><span class="ag-active-name">${escapeHtml(selected.data.name)}</span></div>`
    : `<div class="ag-active-caption"></div>`;

  if (status === 'error' && items.length === 0) {
    setSafeHtml(container, `
      <section class="ag-bottom-zone">
        ${captionHtml}
        <div class="ag-dock">
          <div class="ag-state-panel">
            <span>${t('channels.error')}</span>
            <button type="button" class="retry-btn" data-role="retry-btn">${t('channels.retry')}</button>
          </div>
        </div>
      </section>
    `);
    container.querySelector('[data-role="retry-btn"]')?.addEventListener('click', onRetry);
    return;
  }

  if (status === 'empty' && items.length === 0) {
    setSafeHtml(container, `
      <section class="ag-bottom-zone">
        ${captionHtml}
        <div class="ag-dock">
          <div class="ag-state-panel">
            <span>${t('channels.empty')}</span>
            <button type="button" class="retry-btn" data-role="retry-btn">${t('channels.retry')}</button>
          </div>
        </div>
      </section>
    `);
    container.querySelector('[data-role="retry-btn"]')?.addEventListener('click', onRetry);
    return;
  }

  if (items.length === 0 && (status === 'loading' || status === 'verifying')) {
    const label = status === 'loading' ? t('channels.loading') : t('channels.verifying');
    setSafeHtml(container, `
      <section class="ag-bottom-zone">
        ${captionHtml}
        <div class="ag-dock">
          <div class="ag-state-panel">
            <span class="spinner" aria-hidden="true"></span>
            <span>${label}</span>
          </div>
        </div>
      </section>
    `);
    return;
  }

  setSafeHtml(container, `
    <section class="ag-bottom-zone">
      ${captionHtml}
      <div class="ag-dock">
        <div class="ag-dock-track" data-role="track">
          ${items
            .map((item, idx) => {
              const isFocused = idx === focusedIndex;
              const isPinned = item.kind === 'channel' && Boolean(pinnedIds?.has(item.data.id));
              const v = buildTileStyleAndHtml(item);
              const pinBtn =
                item.kind === 'channel' && onTogglePin
                  ? `<span class="tile-pin-dot ${isPinned ? 'is-pinned' : ''}" data-pin-id="${escapeHtml(item.data.id)}" role="button" aria-label="Pin" title="Pin"></span>`
                  : '';
              return `
                <button
                  type="button"
              class="ag-tile ${item.kind === 'channel' ? 'channel-tile' : `${item.kind}-tile`} ${isFocused ? 'focused' : ''} ${isPinned ? 'pinned' : ''} ${v.hasBanner ? 'has-banner' : ''}"
              style="${escapeHtml(v.style)}"
              data-kind="${item.kind}"
              data-source="${item.kind === 'channel' ? 'iptv' : item.data.source}"
              data-index="${idx}"
                  aria-label="${escapeHtml(item.data.name)}"
                  title="${escapeHtml(item.data.name)}"
                >
                  ${pinBtn}
                  ${v.html}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    </section>
  `);

  container.querySelectorAll<HTMLImageElement>('.ag-tile img').forEach((img) => {
    img.addEventListener('error', () => {
      const card = img.closest<HTMLButtonElement>('.ag-tile');
      const idx = Number(card?.dataset.index ?? -1);
      const item = items[idx];
      if (item) {
        card?.querySelector('.tile-sub-label')?.remove();
        const fallback = document.createElement('span');
        fallback.className = 'ag-tile-wordmark';
        fallback.textContent = item.data.name;
        img.replaceWith(fallback);
      }
    });
  });

  let hoverTimer: number | null = null;
  container.querySelectorAll<HTMLElement>('[data-pin-id]').forEach((pin) => {
    pin.addEventListener('click', (event) => {
      event.stopPropagation();
      const id = pin.dataset.pinId;
      if (id && onTogglePin) onTogglePin(id);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('.ag-tile').forEach((card) => {
    const idx = Number(card.dataset.index);
    card.addEventListener('mouseenter', () => {
      if (hoverTimer !== null) window.clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => {
        hoverTimer = null;
        onFocusIndex(idx);
      }, 150);
    });
    card.addEventListener('mouseleave', () => {
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
    });
    card.addEventListener('focus', () => onFocusIndex(idx));
    card.addEventListener('click', () => {
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      onSelect(items[idx]);
    });
  });

  const activeCard = container.querySelector<HTMLButtonElement>('.ag-tile.focused');
  const track = container.querySelector<HTMLElement>('[data-role="track"]');
  if (track && previousScrollLeft !== null) track.scrollLeft = previousScrollLeft;
  if (hadFocus && activeCard) {
    if (previousFocusedIndex !== String(focusedIndex)) {
      focusAndCenter(activeCard);
    } else {
      focusElement(activeCard);
    }
  } else if (previousFocusedIndex !== undefined && previousFocusedIndex !== String(focusedIndex) && activeCard) {
    scrollElementIntoView(activeCard);
  }
}

/** Move focus without replacing the ribbon DOM or resetting its scroll position. */
export function focusChannelRibbon(container: HTMLElement, index: number): void {
  const cards = Array.from(container.querySelectorAll<HTMLButtonElement>('.ag-tile'));
  const card = cards[index];
  if (!card) return;
  cards.forEach((item, itemIndex) => {
    item.classList.toggle('focused', itemIndex === index);
    if (itemIndex === index) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  });
  const caption = container.querySelector<HTMLElement>('.ag-active-name');
  const selected = cards[index]?.getAttribute('aria-label');
  if (caption && selected) caption.textContent = selected;
  focusAndCenter(card);
}
