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

const RIBBON_WINDOW_SIZE = 40;
const activeRibbonProps = new WeakMap<HTMLElement, RibbonProps>();
const boundRibbonContainers = new WeakSet<HTMLElement>();

function bindRibbonDelegates(container: HTMLElement): void {
  if (boundRibbonContainers.has(container)) return;
  boundRibbonContainers.add(container);
  let hoverTimer: number | null = null;
  const clearHover = () => {
    if (hoverTimer !== null) {
      window.clearTimeout(hoverTimer);
      hoverTimer = null;
    }
  };
  const tileIndex = (target: EventTarget | null): number => {
    const card = (target as HTMLElement | null)?.closest<HTMLElement>('.ag-tile');
    if (!card) return -1;
    const idx = Number(card.dataset.index);
    return Number.isInteger(idx) ? idx : -1;
  };
  container.addEventListener('click', (event) => {
    const props = activeRibbonProps.get(container);
    if (!props) return;
    const pin = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-pin-id]');
    if (pin) {
      event.stopPropagation();
      const id = pin.dataset.pinId;
      if (id && props.onTogglePin) props.onTogglePin(id);
      return;
    }
    const idx = tileIndex(event.target);
    if (idx >= 0 && props.items[idx]) {
      clearHover();
      props.onSelect(props.items[idx]);
    }
  });
  container.addEventListener('focusin', (event) => {
    const props = activeRibbonProps.get(container);
    if (!props) return;
    const idx = tileIndex(event.target);
    if (idx >= 0) props.onFocusIndex(idx);
  });
  container.addEventListener('mouseover', (event) => {
    const props = activeRibbonProps.get(container);
    if (!props) return;
    const idx = tileIndex(event.target);
    if (idx < 0) return;
    clearHover();
    hoverTimer = window.setTimeout(() => {
      hoverTimer = null;
      if (activeRibbonProps.get(container) === props) props.onFocusIndex(idx);
    }, 250);
  });
  container.addEventListener('mouseout', (event) => {
    const related = (event as MouseEvent).relatedTarget as Node | null;
    if (related && container.contains(related)) return;
    clearHover();
  });
  container.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('tile-logo-img') && !img.classList.contains('tile-banner-img')) return;
    const props = activeRibbonProps.get(container);
    const card = img.closest<HTMLElement>('.ag-tile');
    if (!props || !card) return;
    const item = props.items[Number(card.dataset.index)];
    if (!item) return;
    card.querySelector('.tile-sub-label')?.remove();
    const fallback = document.createElement('span');
    fallback.className = 'ag-tile-wordmark';
    fallback.textContent = item.data.name;
    img.replaceWith(fallback);
  }, true);
}

/** Window the long dock to at most RIBBON_WINDOW_SIZE tiles around the focus. */
function ribbonWindow(items: DockItem[], focusedIndex: number): { start: number; end: number } {
  if (items.length <= RIBBON_WINDOW_SIZE) return { start: 0, end: items.length };
  const half = Math.floor(RIBBON_WINDOW_SIZE / 2);
  const start = Math.max(0, Math.min(items.length - RIBBON_WINDOW_SIZE, focusedIndex - half));
  return { start, end: Math.min(items.length, start + RIBBON_WINDOW_SIZE) };
}

export function renderChannelRibbon(container: HTMLElement, props: RibbonProps): void {
  activeRibbonProps.set(container, props);
  bindRibbonDelegates(container);
  const { items, focusedIndex, status, pinnedIds } = props;
  const hadFocus =
    container.contains(document.activeElement) &&
    (document.activeElement as HTMLElement | null)?.classList.contains('ag-tile') === true;
  const previousTrack = container.querySelector<HTMLElement>('[data-role="track"]');
  const previousScrollLeft = previousTrack?.scrollLeft ?? null;
  const previousFocusedIndex = container
    .querySelector<HTMLElement>('.ag-tile.focused')
    ?.dataset.index;
  const previousFocusedId = container
    .querySelector<HTMLElement>('.ag-tile.focused')
    ?.dataset.itemId;
  const selected = items[focusedIndex] ?? null;

  const captionHtml = selected
    ? `<div class="ag-active-caption"><span class="ag-active-name">${escapeHtml(selected.data.name)}</span></div>`
    : `<div class="ag-active-caption"></div>`;

  const statePanel = (label: string) => `
    <section class="ag-bottom-zone">
      ${captionHtml}
      <div class="ag-dock">
        <div class="ag-state-panel">
          <span>${label}</span>
          <button type="button" class="retry-btn" data-role="retry-btn">${t('channels.retry')}</button>
        </div>
      </div>
    </section>
  `;
  if (status === 'error' && items.length === 0) {
    setSafeHtml(container, statePanel(t('channels.error')));
    return;
  }
  if (status === 'empty' && items.length === 0) {
    setSafeHtml(container, statePanel(t('channels.empty')));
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

  const { start, end } = ribbonWindow(items, focusedIndex);
  const leftSpacer = start > 0 ? `<div class="ag-tile-window-spacer" aria-hidden="true" style="grid-column: span ${start}; margin-right: -16px;"></div>` : '';
  const rightSpacer = end < items.length ? `<div class="ag-tile-window-spacer" aria-hidden="true" style="grid-column: span ${items.length - end}; margin-right: -16px;"></div>` : '';

  setSafeHtml(container, `
    <section class="ag-bottom-zone">
      ${captionHtml}
      <div class="ag-dock">
        <div class="ag-dock-track" data-role="track">
          ${leftSpacer}
          ${items
            .slice(start, end)
            .map((item, offset) => {
              const idx = start + offset;
              const isFocused = idx === focusedIndex;
              const isPinned = item.kind === 'channel' && Boolean(pinnedIds?.has(item.data.id));
              const v = buildTileStyleAndHtml(item);
              const pinBtn =
                item.kind === 'channel' && props.onTogglePin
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
                  data-item-id="${escapeHtml(item.data.id)}"
                  aria-label="${escapeHtml(item.data.name)}"
                  title="${escapeHtml(item.data.name)}"
                >
                  ${pinBtn}
                  ${v.html}
                </button>
              `;
            })
            .join('')}
          ${rightSpacer}
        </div>
      </div>
    </section>
  `);

  container.querySelector('[data-role="retry-btn"]')?.addEventListener('click', props.onRetry);

  const activeCard = container.querySelector<HTMLButtonElement>('.ag-tile.focused');
  const focusById = previousFocusedId && previousFocusedIndex === String(focusedIndex)
    ? container.querySelector<HTMLButtonElement>(`[data-item-id="${CSS.escape(previousFocusedId)}"]`)
    : null;
  const focusTarget = focusById ?? activeCard;
  const track = container.querySelector<HTMLElement>('[data-role="track"]');
  if (track && previousScrollLeft !== null) track.scrollLeft = previousScrollLeft;
  if (hadFocus && focusTarget) {
    if (previousFocusedIndex !== String(focusedIndex) || !focusById) {
      focusAndCenter(focusTarget);
    } else {
      focusElement(focusTarget);
    }
  } else if (previousFocusedIndex !== undefined && previousFocusedIndex !== String(focusedIndex) && focusTarget) {
    scrollElementIntoView(focusTarget);
  }
}

/** Move focus by absolute item index without rebuilding the ribbon DOM.
 * Returns false when the target index lies outside the current render window.
 */
export function focusChannelRibbon(container: HTMLElement, index: number): boolean {
  const cards = Array.from(container.querySelectorAll<HTMLButtonElement>('.ag-tile'));
  const itemId = activeRibbonProps.get(container)?.items[index]?.data.id;
  const card = (itemId
    ? cards.find((item) => item.dataset.itemId === itemId)
    : undefined) ?? cards.find((item) => Number(item.dataset.index) === index);
  if (!card) return false;
  cards.forEach((item) => {
    const isFocused = Number(item.dataset.index) === index;
    item.classList.toggle('focused', isFocused);
    if (isFocused) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  });
  const caption = container.querySelector<HTMLElement>('.ag-active-name');
  const selected = card.getAttribute('aria-label');
  if (caption && selected) caption.textContent = selected;
  focusAndCenter(card);
  return true;
}
