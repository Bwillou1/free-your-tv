import Hls from 'hls.js';

export interface PlayerController {
  destroy: () => void;
}

/**
 * Attaches an HLS stream to a <video> element using hls.js,
 * with automatic fallback to native HLS playback (Safari / webOS / iOS).
 */
export function playHlsStream(
  video: HTMLVideoElement,
  url: string,
  callbacks: { onReady?: () => void; onError?: () => void } = {}
): PlayerController {
  let hls: Hls | null = null;
  let destroyed = false;

  const tryPlay = () => {
    video.play().catch(() => {
      // Autoplay might require user interaction in some desktop browsers.
    });
  };

  if (Hls.isSupported()) {
    hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true
    });
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (destroyed) return;
      callbacks.onReady?.();
      tryPlay();
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (destroyed) return;
      if (data.fatal) {
        callbacks.onError?.();
      }
    });
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = url;
    const onLoaded = () => {
      if (destroyed) return;
      callbacks.onReady?.();
      tryPlay();
    };
    const onErr = () => {
      if (destroyed) return;
      callbacks.onError?.();
    };
    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onErr, { once: true });
  } else {
    callbacks.onError?.();
  }

  return {
    destroy: () => {
      destroyed = true;
      if (hls) {
        hls.destroy();
        hls = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  };
}
