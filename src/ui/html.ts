import DOMPurify from 'dompurify';

const SANITIZE_CONFIG = {
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'base', 'link', 'meta', 'style'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'srcdoc', 'formaction'],
  ALLOW_ARIA_ATTR: true,
  ALLOW_DATA_ATTR: true,
  ADD_ATTR: ['target', 'rel', 'referrerpolicy', 'decoding', 'loading']
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Sanitizes dynamic HTML markup with DOMPurify before DOM insertion.
 * Removes scripts, frames, inline event handlers, and unsafe URI schemes.
 */
export function sanitizeHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, SANITIZE_CONFIG);
}

/** Safely replaces an element's HTML content using DOMPurify. */
export function setSafeHtml(element: Element, html: string): void {
  element.innerHTML = sanitizeHtml(html);
}
