import type { LiveChannel } from './iptvApi';

/**
 * Verifies in real time from the browser that a stream URL returns a valid #EXTM3U manifest.
 * Streams that fail CORS, time out, or return non-HLS payloads are excluded.
 */
export async function checkManifest(url: string, timeoutMs = 4500): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      mode: 'cors'
    });
    if (!response.ok) return false;
    const text = await response.text();
    return text.trimStart().startsWith('#EXTM3U');
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Filters candidate channels concurrently, invoking `onActive` as soon as each active stream
 * is confirmed so the TV UI populates immediately without blocking.
 */
export async function verifyActiveChannels(
  candidates: LiveChannel[],
  options: {
    concurrency?: number;
    maxActive?: number;
    signal?: AbortSignal;
    onActive?: (channel: LiveChannel) => void;
  } = {}
): Promise<LiveChannel[]> {
  const { concurrency = 6, maxActive = 18, signal, onActive } = options;
  const active: LiveChannel[] = [];
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < candidates.length && active.length < maxActive) {
      if (signal?.aborted) return;
      const item = candidates[cursor++];
      const isOk = await checkManifest(item.streamUrl);
      if (signal?.aborted) return;
      if (isOk && active.length < maxActive) {
        active.push(item);
        onActive?.(item);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return active;
}
