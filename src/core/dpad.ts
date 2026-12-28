export interface DpadHandlers {
  onLeft?: () => void;
  onRight?: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onSelect?: () => void;
  onBack?: () => void;
}

/**
 * Registers keyboard / TV remote D-Pad navigation listeners.
 * Returns a cleanup function.
 */
export function attachDpad(handlers: DpadHandlers): () => void {
  const REPEAT_THROTTLE_MS = 220;
  let lastRepeatAt = 0;

  const listener = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    // The player owns arrows and Back while its video or zapping guide has focus.
    if (target?.closest?.('.player-overlay')) return;
    const tag = target?.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
      if (event.key === 'Escape') {
        handlers.onBack?.();
      }
      return;
    }

    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      event.preventDefault();
      if (event.repeat) {
        const now = Date.now();
        if (now - lastRepeatAt < REPEAT_THROTTLE_MS) return;
        lastRepeatAt = now;
      } else {
        lastRepeatAt = Date.now();
      }
    }

    switch (event.key) {
      case 'ArrowLeft':
        handlers.onLeft?.();
        break;
      case 'ArrowRight':
        handlers.onRight?.();
        break;
      case 'ArrowUp':
        handlers.onUp?.();
        break;
      case 'ArrowDown':
        handlers.onDown?.();
        break;
      case 'Enter':
        if (tag !== 'BUTTON') {
          event.preventDefault();
          handlers.onSelect?.();
        }
        break;
      case 'Escape':
      case 'Backspace':
        event.preventDefault();
        handlers.onBack?.();
        break;
    }
  };

  window.addEventListener('keydown', listener);
  return () => window.removeEventListener('keydown', listener);
}
