/**
 * Hardens the browser EME (Encrypted Media Extensions) API so no player or
 * third-party script inside this app can negotiate a decryption key session.
 */
const EME_LOCKDOWN_FLAG = Symbol.for('free-your-tv.eme-lockdown');

let installed = false;

function rejectMediaKeySystemAccess(): Promise<MediaKeySystemAccess> {
  const message = 'Encrypted Media Extensions (EME) are disabled by free-your-tv.';
  const error =
    typeof DOMException === 'function'
      ? new DOMException(message, 'NotSupportedError')
      : new Error(message);
  return Promise.reject(error);
}

/**
 * Overrides `navigator.requestMediaKeySystemAccess` to always reject with
 * `NotSupportedError`. Safe to call multiple times and in non-browser runtimes.
 */
export function installEmeLockdown(): boolean {
  if (installed) return true;
  if (typeof navigator === 'undefined') return false;

  const nav = navigator as Navigator & { [EME_LOCKDOWN_FLAG]?: boolean };
  if (nav[EME_LOCKDOWN_FLAG]) {
    installed = true;
    return true;
  }

  try {
    Object.defineProperty(nav, 'requestMediaKeySystemAccess', {
      value: rejectMediaKeySystemAccess,
      writable: false,
      configurable: false,
      enumerable: false
    });
    nav[EME_LOCKDOWN_FLAG] = true;
    installed = true;
    return true;
  } catch {
    try {
      (nav as unknown as Record<string, unknown>).requestMediaKeySystemAccess =
        rejectMediaKeySystemAccess;
      nav[EME_LOCKDOWN_FLAG] = true;
      installed = true;
      return true;
    } catch {
      return false;
    }
  }
}

export function isEmeLockdownInstalled(): boolean {
  return installed;
}
