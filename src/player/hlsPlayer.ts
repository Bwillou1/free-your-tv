import Hls, {
  type HlsConfig,
  type Loader,
  type LoaderCallbacks,
  type LoaderConfiguration,
  type LoaderContext
} from 'hls.js';
import { getPlayerPolicy, getSecurityPolicy } from '../core/remoteGate';
import { loadPreferences, type VideoQuality } from '../core/preferences';
import { isAllowedStreamDestinationUrl, validateStreamDestinationUrl } from '../streams/streamDestination';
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
  /** Skip the redundant manifest preflight when the channel was just verified. */
  skipPreflight?: boolean;
  /** Low-bandwidth muted preview (TV guide): force lowest level and tiny buffer. */
  preview?: boolean;
}

interface TvProfile {
  modest: boolean;
  qualityCap: VideoQuality;
}

/** Detect constrained TV hardware without using core count as a performance proxy. */
function detectTvProfile(): TvProfile {
  let modest = false;
  if (typeof document !== 'undefined') {
    modest =
      document.documentElement.classList.contains('platform-tizen') ||
      document.documentElement.classList.contains('platform-webos') ||
      document.documentElement.classList.contains('platform-androidtv');
  }
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) modest = true;
    if (/tizen|webos|android tv|fire tv|smart tv|aftr|bravia|viera/i.test(nav.userAgent || '')) {
      modest = true;
    }
  }
  const qualityCap = typeof localStorage !== 'undefined' ? loadPreferences().videoQuality : 'auto';
  return { modest, qualityCap };
}

/** D8: publish the constrained-TV signal so CSS can drop expensive effects. */
export function isModestTvProfile(): boolean {
  const profile = detectTvProfile();
  return profile.modest;
}

function qualityCapHeight(cap: VideoQuality): number {
  if (cap === '720p') return 720;
  if (cap === '1080p') return 1080;
  return Number.POSITIVE_INFINITY;
}

/**
 * hls.js loader wrapper (F2): every playlist variant, audio/subtitle track,
 * media segment, init segment and decryption key request passes through the
 * shared destination policy before any network request is issued.
 */
function createDestinationValidatedLoader(onBlocked: () => void) {
  return class DestinationValidatedLoader<T extends LoaderContext> implements Loader<T> {
    private readonly inner: Loader<T>;

    constructor(config: HlsConfig) {
      this.inner = new Hls.DefaultConfig.loader(config) as Loader<T>;
    }

    get context(): T | null {
      return this.inner.context;
    }

    set context(value: T | null) {
      this.inner.context = value;
    }

    get stats() {
      return this.inner.stats;
    }

    load(context: T, config: LoaderConfiguration, callbacks: LoaderCallbacks<T>): void {
      if (!isAllowedStreamDestinationUrl(context.url)) {
        onBlocked();
        callbacks.onError(
          { code: 0, text: 'Blocked by stream destination policy' },
          context,
          null,
          this.inner.stats
        );
        return;
      }
      this.inner.load(context, config, callbacks);
    }

    destroy(): void {
      this.inner.destroy();
    }

    abort(): void {
      this.inner.abort();
    }

    getCacheAge(): number | null {
      return this.inner.getCacheAge?.() ?? null;
    }

    getResponseHeader(name: string): string | null {
      return this.inner.getResponseHeader?.(name) ?? null;
    }
  };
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
  let removeLifecycleListeners: (() => void) | null = null;
  let resumeOnVisible = false;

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
    removeLifecycleListeners?.();
    removeLifecycleListeners = null;
    resumeOnVisible = false;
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

  // D3: stop HLS segment loading when the page is hidden/unloaded, and resume
  // lazily only if playback was active when it went away.
  const onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      resumeOnVisible = !video.paused;
      video.pause();
      hls?.stopLoad();
    } else if (document.visibilityState === 'visible' && resumeOnVisible) {
      resumeOnVisible = false;
      if (!destroyed && !rejected) {
        hls?.startLoad();
        // Native HLS has no hls.js instance but must resume too.
        tryPlay();
      }
    }
  };
  const onPageHide = (): void => {
    resumeOnVisible = false;
    video.pause();
    hls?.stopLoad();
  };
  removeLifecycleListeners = () => {
    if (typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
  }

  const setupHls = (): void => {
    listenForEncryption();
    const playerPolicy = getPlayerPolicy();
    const profile = detectTvProfile();
    const isPreview = callbacks.preview === true;
    const maxCapHeight = isPreview ? 480 : qualityCapHeight(profile.qualityCap);
    const isPackagedWebView =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' || 'tizen' in window);
    const isLowMemTv =
      typeof document !== 'undefined' &&
      (document.documentElement.classList.contains('platform-tizen') ||
        document.documentElement.classList.contains('platform-webos') ||
        document.documentElement.classList.contains('platform-androidtv'));
    const blockDestination = (): void => {
      const validation = validateStreamDestinationUrl(url);
      reject({
        reason: 'destination',
        channel: channel?.name,
        method: validation.ok ? 'DESTINATION_SUBREQUEST' : `DESTINATION_${(validation.issue ?? 'blocked').toUpperCase()}`
      });
    };
    const validatedLoader = createDestinationValidatedLoader(blockDestination);
    hls = new Hls({
      // Disable Blob Web Workers inside file:// packaged TV WebViews (Samsung Tizen 9.0).
      enableWorker: !isPackagedWebView,
      lowLatencyMode: !isPackagedWebView,
      // D1: always cap to player size and let hls.js ABR choose the level.
      capLevelToPlayerSize: true,
      maxBufferLength: isPreview || isLowMemTv || profile.modest ? 10 : playerPolicy.maxBufferLength,
      maxMaxBufferLength: isPreview || isLowMemTv || profile.modest ? 20 : 60,
      abrEwmaDefaultEstimate: isLowMemTv || profile.modest ? 2_000_000 : 500_000,
      liveSyncDurationCount: playerPolicy.liveSyncDurationCount,
      // Hard security floor (F3): EME and software AES stay disabled in the
      // client no matter what a remote configuration asks for.
      enableSoftwareAES: false,
      emeEnabled: false,
      // Validate every sub-request destination (playlists, segments, inits, keys).
      loader: validatedLoader as HlsConfig['loader'],
      pLoader: validatedLoader as NonNullable<HlsConfig['pLoader']>,
      xhrSetup: (xhr, requestUrl) => {
        if (!isAllowedStreamDestinationUrl(requestUrl)) {
          xhr.abort();
        }
      }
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
    let lastFrameSampleAt = 0;
    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      if (destroyed || rejected || !hls) return;
      if (isPreview) {
        // Guide preview: lowest variant only, never compete with live playback.
        hls.currentLevel = 0;
      } else {
        // Cap ABR to the persisted user ceiling instead of forcing max quality.
        let capIdx = data.levels.length - 1;
        data.levels.forEach((level, idx) => {
          if ((level.height || 0) > maxCapHeight && idx < capIdx) capIdx = idx - 1;
        });
        hls.autoLevelCapping = Math.max(0, capIdx);
      }
      callbacks.onReady?.();
      tryPlay();
    });
    hls.on(Hls.Events.FRAG_LOADED, () => {
      if (destroyed || rejected || !hls || isPreview) return;
      // D1: degrade resolution on sustained frame drops (constrained TV GPUs).
      const now = Date.now();
      if (now - lastFrameSampleAt < 8_000) return;
      const quality = video.getVideoPlaybackQuality?.();
      if (!quality || quality.totalVideoFrames < 30) return;
      lastFrameSampleAt = now;
      const dropRatio = quality.droppedVideoFrames / quality.totalVideoFrames;
      const threshold = profile.modest || isLowMemTv ? 0.12 : 0.25;
      if (dropRatio > threshold) {
        const currentCap = hls.autoLevelCapping;
        const target = currentCap === -1 ? hls.levels.length - 1 : currentCap;
        if (target > 0) {
          hls.autoLevelCapping = target - 1;
          if (hls.currentLevel > target - 1) hls.nextLevel = target - 1;
        }
      }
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
      if (parsed.protocol === 'https:' && isAllowedStreamDestinationUrl(url)) {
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
    if (callbacks.skipPreflight) {
      // Security policies still apply synchronously; only the redundant
      // network manifest probe is skipped for recently verified channels.
      const immediate = getStreamRejection(url, channel);
      if (immediate) {
        reject(immediate);
        return;
      }
    }
    const rejection = callbacks.skipPreflight ? null : await checkStream(url, channel, abort.signal);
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
      removeLifecycleListeners?.();
      removeLifecycleListeners = null;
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
