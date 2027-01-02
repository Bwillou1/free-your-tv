export interface DpadHandlers {
  onLeft?: () => void;
  onRight?: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onChannelUp?: () => void;
  onChannelDown?: () => void;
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

  const normalizeKey = (event: KeyboardEvent): string => {
    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ChannelUp' ||
      event.key === 'ChannelDown' ||
      event.key === 'Enter' ||
      event.key === 'Escape' ||
      event.key === 'Backspace'
    ) {
      return event.key;
    }
    switch (event.keyCode) {
      case 37:
        return 'ArrowLeft';
      case 38:
        return 'ArrowUp';
      case 39:
        return 'ArrowRight';
      case 40:
        return 'ArrowDown';
      case 427:
        return 'ChannelUp';
      case 428:
        return 'ChannelDown';
      case 13:
        return 'Enter';
      case 27:
      case 8:
      case 10009: // Samsung Tizen Return key
        return 'Escape';
      default:
        return event.key;
    }
  };

  const listener = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    const key = normalizeKey(event);
    // The player owns arrows and Back while its video or zapping guide has focus.
    if (target?.closest?.('.player-overlay')) return;
    const tag = target?.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
      if (key === 'Escape') {
        handlers.onBack?.();
      }
      return;
    }

    if (
      key === 'ArrowLeft' ||
      key === 'ArrowRight' ||
      key === 'ArrowUp' ||
      key === 'ArrowDown'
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

    switch (key) {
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
      case 'ChannelUp':
        event.preventDefault();
        handlers.onChannelUp?.();
        break;
      case 'ChannelDown':
        event.preventDefault();
        handlers.onChannelDown?.();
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
