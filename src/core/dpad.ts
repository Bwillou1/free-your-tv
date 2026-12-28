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

    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        handlers.onLeft?.();
        break;
      case 'ArrowRight':
        event.preventDefault();
        handlers.onRight?.();
        break;
      case 'ArrowUp':
        event.preventDefault();
        handlers.onUp?.();
        break;
      case 'ArrowDown':
        event.preventDefault();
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
