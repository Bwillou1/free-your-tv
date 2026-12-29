const HUD_ID = 'fytv-numeric-zap-hud';
const COMMIT_DELAY_MS = 950;
const MAX_DIGITS = 4;

export interface NumericZapOptions {
  /** Called when the user finishes typing a channel number (1-indexed). */
  onTune: (channelNumber: number) => void;
  /** Return false when typing digits inside an input, modal, or player. */
  isActive: () => boolean;
}

/**
 * Listens for digit keys (0-9) on the TV remote or keyboard, displays a quiet
 * top-right numeric OSD badge, and jumps directly to the matching channel number.
 */
export function attachNumericZap(options: NumericZapOptions): () => void {
  let buffer = '';
  let commitTimer: ReturnType<typeof setTimeout> | null = null;

  const hideHud = (): void => {
    document.getElementById(HUD_ID)?.remove();
  };

  const showHud = (text: string): void => {
    let el = document.getElementById(HUD_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = HUD_ID;
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.style.cssText = [
        'position:fixed',
        'top:32px',
        'right:40px',
        'z-index:900',
        'padding:10px 18px',
        'border-radius:10px',
        'border:1px solid rgba(255,255,255,0.18)',
        'background:rgba(9,9,11,0.88)',
        'backdrop-filter:blur(16px)',
        'color:#f4f4f5',
        'font-family:"SF Mono","JetBrains Mono",ui-monospace,monospace',
        'font-size:32px',
        'font-weight:600',
        'letter-spacing:0.08em',
        'font-variant-numeric:tabular-nums'
      ].join(';');
      document.body.appendChild(el);
    }
    el.textContent = text;
  };

  const commit = (): void => {
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
    const value = Number.parseInt(buffer, 10);
    buffer = '';
    hideHud();
    if (Number.isFinite(value) && value > 0) {
      options.onTune(value);
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!options.isActive()) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      if (buffer.length >= MAX_DIGITS) buffer = '';
      buffer += event.key;
      showHud(buffer);
      if (commitTimer) clearTimeout(commitTimer);
      commitTimer = setTimeout(commit, COMMIT_DELAY_MS);
    } else if (event.key === 'Enter' && buffer.length > 0) {
      event.preventDefault();
      commit();
    } else if ((event.key === 'Escape' || event.key === 'Backspace') && buffer.length > 0) {
      event.preventDefault();
      buffer = '';
      if (commitTimer) clearTimeout(commitTimer);
      commitTimer = null;
      hideHud();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    if (commitTimer) clearTimeout(commitTimer);
    hideHud();
  };
}
