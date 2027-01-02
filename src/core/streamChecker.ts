import type { LiveChannel } from './iptvApi';
import {
  getStreamRejection,
  inspectHlsManifest,
  streamGuard,
  type StreamChannelIdentity
} from '../streams/streamGuard';
import { isAllowedStreamDestinationUrl } from '../streams/streamDestination';

/**
 * Verifies in real time from the browser that a stream URL returns a valid #EXTM3U manifest.
 * Streams that fail CORS, time out, contain encryption keys, or match the blocklist are excluded.
 */
export async function checkManifest(
  url: string,
  timeoutMs = 4500,
  channel?: StreamChannelIdentity
): Promise<boolean> {
  await streamGuard.ready();
  if (getStreamRejection(url, channel)) return false;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      mode: 'cors'
    });
    if (!response.ok) return false;
    // getStreamRejection already applied the destination policy to the
    // initial URL; re-validate the final URL after redirects as well.
    if (response.url && !isAllowedStreamDestinationUrl(response.url)) return false;
    const text = await response.text();
    if (!text.trimStart().startsWith('#EXTM3U')) return false;
    return !inspectHlsManifest(text, channel) && !getStreamRejection(url, channel);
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
      const isOk = await checkManifest(item.streamUrl, 4500, item);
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
