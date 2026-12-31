import Hls from 'hls.js';
import { getPlayerPolicy, getSecurityPolicy } from '../core/remoteGate';
import { installEmeLockdown } from '../streams/emeGuard';
import {
  checkStream,
  getStreamRejection,
  inspectHlsManifest,
  inspectHlsMetadata,
  streamGuard,
  type StreamChannelIdentity,
  type StreamRejection
} from '../streams/streamGuard';

export interface PlayerController {
  destroy: () => void;
}

export interface PlayHlsCallbacks {
  onReady?: () => void;
  onError?: () => void;
  onReject?: (rejection: StreamRejection) => void;
}

function clearVideo(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  // Load stops the old resource after the source attribute is removed.
  video.load();
}

function configureVideo(video: HTMLVideoElement): void {
  video.playsInline = true;
  video.autoplay = true;
  video.preload = 'auto';
  video.setAttribute?.('playsinline', '');
  video.setAttribute?.('webkit-playsinline', '');
}

/**
 * Attaches an HLS stream to a <video> element using hls.js,
 * with automatic fallback to native HLS playback (Safari / webOS / iOS).
 * Every path passes through the stream guard before a source is attached.
 */
export function playHlsStream(
  video: HTMLVideoElement,
  url: string,
  callbacks: PlayHlsCallbacks = {},
  channel?: StreamChannelIdentity
): PlayerController {
  installEmeLockdown();
  configureVideo(video);
  let hls: Hls | null = null;
  let destroyed = false;
  let rejected = false;
  const abort = new AbortController();
  let removeNativeListeners: (() => void) | null = null;
  let removeEncryptionListeners: (() => void) | null = null;

  const reject = (rejection: StreamRejection): void => {
    if (destroyed || rejected) return;
    rejected = true;
    abort.abort();
    if (hls) {
      hls.destroy();
      hls = null;
    }
    removeEncryptionListeners?.();
    removeEncryptionListeners = null;
    removeNativeListeners?.();
    removeNativeListeners = null;
    clearVideo(video);
    callbacks.onReject?.(rejection);
  };

  const listenForEncryption = (): void => {
    if (removeEncryptionListeners) return;
    const onEncrypted = () => reject({ reason: 'drm', channel: channel?.name });
    video.addEventListener('encrypted', onEncrypted);
    video.addEventListener('webkitneedkey', onEncrypted);
    removeEncryptionListeners = () => {
      video.removeEventListener('encrypted', onEncrypted);
      video.removeEventListener('webkitneedkey', onEncrypted);
    };
  };

  const tryPlay = () => {
    if (destroyed || rejected) return;
    void video.play().catch(() => {
      // Autoplay might require user interaction in some desktop browsers.
    });
  };

  const inspectMetadata = (data: unknown): boolean => {
    const rejection = inspectHlsMetadata(data);
    if (rejection) {
      reject({ ...rejection, channel: channel?.name });
      return true;
    }
    return false;
  };

  const onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      video.pause();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  const setupHls = (): void => {
    listenForEncryption();
    const playerPolicy = getPlayerPolicy();
    const highPerfDevice =
      typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 0) >= 6;
    const isPackagedWebView =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' || 'tizen' in window);
    const isLowMemTv =
      typeof document !== 'undefined' &&
      (document.documentElement.classList.contains('platform-tizen') ||
        document.documentElement.classList.contains('platform-webos') ||
        document.documentElement.classList.contains('platform-androidtv'));
    hls = new Hls({
      // Disable Blob Web Workers inside file:// packaged TV WebViews (Samsung Tizen 9.0).
      enableWorker: !isPackagedWebView,
      lowLatencyMode: !isPackagedWebView,
      capLevelToPlayerSize: isLowMemTv ? true : !highPerfDevice,
      maxBufferLength: isLowMemTv ? 10 : playerPolicy.maxBufferLength,
      maxMaxBufferLength: isLowMemTv ? 20 : 60,
      abrEwmaDefaultEstimate: isLowMemTv ? 2_000_000 : 500_000,
      liveSyncDurationCount: playerPolicy.liveSyncDurationCount,
      // Keep software AES decryption and EME disabled unless explicitly configured otherwise.
      enableSoftwareAES: !playerPolicy.disableSoftwareAes,
      emeEnabled: !playerPolicy.disableEme
    });

    hls.on(Hls.Events.MANIFEST_LOADED, (_event, data) => {
      if (inspectMetadata(data)) return;
    });
    hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
      const rejection = inspectHlsManifest(data.details.m3u8, channel) ?? inspectHlsMetadata(data.details);
      if (rejection) reject({ ...rejection, channel: channel?.name });
    });
    hls.on(Hls.Events.AUDIO_TRACK_LOADED, (_event, data) => {
      const rejection = inspectHlsManifest(data.details.m3u8, channel) ?? inspectHlsMetadata(data.details);
      if (rejection) reject({ ...rejection, channel: channel?.name });
    });
    hls.on(Hls.Events.FRAG_LOADING, (_event, data) => {
      inspectMetadata(data);
    });
    hls.on(Hls.Events.KEY_LOADING, (_event, data) => {
      inspectMetadata(data);
    });
    hls.on(Hls.Events.KEY_LOADED, (_event, data) => {
      inspectMetadata(data);
    });
    hls.on(Hls.Events.FRAG_DECRYPTED, (_event, data) => {
      inspectMetadata(data);
    });
    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      if (destroyed || rejected) return;
      if (highPerfDevice && hls && data.levels.length > 1) {
        let bestIdx = 0;
        let bestScore = -1;
        data.levels.forEach((level, idx) => {
          const score = (level.height || 0) * 100_000 + (level.bitrate || 0);
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        });
        hls.nextLevel = bestIdx;
      }
      callbacks.onReady?.();
      tryPlay();
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (destroyed || rejected) return;
      if (inspectMetadata(data)) return;
      const status = typeof data.response?.code === 'number' ? data.response.code : 0;
      if (getSecurityPolicy().hardBlockStatuses.includes(status)) {
        reject({ reason: 'http', status, channel: channel?.name });
        return;
      }
      if (data.fatal) callbacks.onError?.();
    });

    hls.loadSource(url);
    hls.attachMedia(video);
  };

  const setupNativeHls = (): void => {
    listenForEncryption();
    const onLoaded = () => {
      if (destroyed || rejected) return;
      callbacks.onReady?.();
      tryPlay();
    };
    const onErr = () => {
      if (destroyed || rejected) return;
      callbacks.onError?.();
    };
    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onErr, { once: true });
    removeNativeListeners = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onErr);
    };
    let safeHref = '';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeHref = parsed.href;
      }
    } catch {
      safeHref = '';
    }
    if (!safeHref) {
      callbacks.onError?.();
      return;
    }
    video.src = safeHref;
  };

  // The guard emits an immediate status snapshot; defer it so callers can finish
  // assigning their controller before a cached blocklist rejection is delivered.
  const unsubscribe = streamGuard.subscribe(() => {
    queueMicrotask(() => {
      if (destroyed || rejected) return;
      const rejection = getStreamRejection(url, channel);
      if (rejection) reject(rejection);
    });
  });

  const start = async (): Promise<void> => {
    const rejection = await checkStream(url, channel, abort.signal);
    if (destroyed || rejected) return;
    if (rejection) {
      reject(rejection);
      return;
    }
    const isTizen = typeof window !== 'undefined' && 'tizen' in window;
    const canNativeHls = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    if (isTizen && canNativeHls) {
      // Prefer Samsung Tizen hardware-accelerated native HLS decoder (smooth on ARM32 TVs).
      setupNativeHls();
    } else if (Hls.isSupported()) {
      setupHls();
    } else if (canNativeHls) {
      setupNativeHls();
    } else {
      callbacks.onError?.();
    }
  };
  void start();

  return {
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      abort.abort();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      unsubscribe();
      removeEncryptionListeners?.();
      removeEncryptionListeners = null;
      removeNativeListeners?.();
      removeNativeListeners = null;
      if (hls) {
        hls.destroy();
        hls = null;
      }
      clearVideo(video);
    }
  };
}
