/** Focus helpers with safe fallbacks for older TV browser DOM implementations. */
export function focusElement(element: HTMLElement | null | undefined): void {
  if (!element) return;
  try {
    element.focus({ preventScroll: true });
  } catch {
    try {
      element.focus();
    } catch {
      // A detached element can reject focus; navigation should continue safely.
    }
  }
}

export function scrollElementIntoView(
  element: HTMLElement | null | undefined,
  centered = true
): void {
  if (!element) return;
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTizen =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('platform-tizen');
  try {
    element.scrollIntoView({
      behavior: reduceMotion || isTizen ? 'auto' : 'smooth',
      inline: centered ? 'center' : 'nearest',
      block: 'nearest'
    });
  } catch {
    try {
      element.scrollIntoView();
    } catch {
      // Some embedded TV browsers expose no scrolling implementation.
    }
  }
}

export function focusAndCenter(element: HTMLElement | null | undefined): void {
  focusElement(element);
  scrollElementIntoView(element);
}
