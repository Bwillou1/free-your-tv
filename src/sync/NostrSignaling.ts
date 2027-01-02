import { finalizeEvent, verifyEvent, type Event as NostrEvent } from 'nostr-tools/pure';
import { SimplePool } from 'nostr-tools/pool';
import type { Filter } from 'nostr-tools/filter';
import { v2 as nip44 } from 'nostr-tools/nip44';
import type { NostrIdentity } from './identity';
import { isPublicKey } from './protocol';

export type SignalingStatus = 'connecting' | 'connected' | 'error' | 'closed';

export interface NostrSignalingOptions {
  relays: readonly string[];
  identity: NostrIdentity;
  onMessage: (
    payload: unknown,
    senderPublicKey: string,
    event: NostrEvent
  ) => void | Promise<void>;
  onStatus?: (status: SignalingStatus) => void;
  /**
   * Pre-decryption sender gate (F8): return false to drop the event before
   * any NIP-44 decryption work is spent on an unknown sender.
   */
  shouldAcceptSender?: (senderPublicKey: string) => boolean;
  /** Maximum accepted encrypted content length in characters. */
  maxEncryptedContentLength?: number;
  /** Maximum accepted decrypted plaintext length in characters. */
  maxPlaintextLength?: number;
  /** Per-sender decryption rate limit (defaults: 60 events per 10 seconds). */
  maxEventsPerWindow?: number;
  rateLimitWindowMs?: number;
}

export interface NostrSendOptions {
  kind?: number;
  tags?: string[][];
  createdAt?: number;
}

interface ClosableSubscription {
  close: (reason?: string) => void | Promise<void>;
}

// NIP-44 caps plaintext at 65,535 bytes; base64 framing stays below ~90k
// characters. Anything larger can never be a legitimate payload (was 250k).
const MAX_ENCRYPTED_CONTENT_LENGTH = 90_000;
const MAX_PLAINTEXT_LENGTH = 65_535;
const DEFAULT_MAX_EVENTS_PER_WINDOW = 60;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 10_000;
const MAX_REMEMBERED_EVENTS = 500;

/**
 * A SimplePool-based Nostr transport. Every published event has an encrypted
 * NIP-44 content field; relay operators only see ciphertext and public metadata.
 */
export class NostrSignaling {
  private readonly pool = new SimplePool({ enableReconnect: true, enablePing: false });
  private subscription: ClosableSubscription | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private currentFilter: Filter | null = null;
  private readonly seenEventIds = new Set<string>();
  private readonly senderWindows = new Map<string, number[]>();
  private started = false;
  private closed = false;

  constructor(private readonly options: NostrSignalingOptions) {}

  private resetSubscription(reason: string): void {
    const subscription = this.subscription;
    this.subscription = null;
    if (subscription) {
      void Promise.resolve(subscription.close(reason)).catch(() => undefined);
    }
    this.pool.destroy();
  }

  private scheduleRestart(filter: Filter): void {
    const effectiveFilter = this.currentFilter ?? filter;
    if (this.closed || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.start(effectiveFilter).catch(() => {
        if (this.closed) return;
        this.started = false;
        this.resetSubscription('retry');
        this.options.onStatus?.('error');
        this.scheduleRestart(effectiveFilter);
      });
    }, 5000);
  }

  async start(filter: Filter): Promise<void> {
    this.currentFilter = filter;
    if (this.started || this.closed) return;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.started = true;
    this.options.onStatus?.('connecting');

    try {
      // Connect first so subscribeMany cannot race our all-relays-failed path.
      const results = await Promise.allSettled(
        this.options.relays.map((url) => this.pool.ensureRelay(url, { connectionTimeout: 6000 }))
      );
      if (this.closed || !this.started) return;
      if (results.every((result) => result.status === 'rejected')) {
        this.started = false;
        this.resetSubscription('retry');
        this.options.onStatus?.('error');
        this.scheduleRestart(filter);
        return;
      }

      this.subscription = this.pool.subscribeMany([...this.options.relays], filter, {
        maxWait: 6000,
        onevent: (event) => {
          void this.handleEvent(event);
        },
        onclose: () => {
          if (this.closed || !this.started) return;
          this.started = false;
          this.resetSubscription('reconnect');
          this.options.onStatus?.('error');
          this.scheduleRestart(filter);
        }
      });
      if (this.started && !this.closed) this.options.onStatus?.('connected');
    } catch (error) {
      if (this.closed || !this.started) return;
      this.started = false;
      this.resetSubscription('retry');
      this.options.onStatus?.('error');
      this.scheduleRestart(filter);
      throw error;
    }
  }

  /**
   * Replace the active subscription filter (e.g. open/close a pairing window
   * or restrict delivery to an authorized sender) without losing the pool.
   */
  async updateFilter(filter: Filter): Promise<void> {
    this.currentFilter = filter;
    if (this.closed || !this.started) return;
    this.started = false;
    this.resetSubscription('filter-change');
    await this.start(filter);
  }

  /** Whether a subscription/connection cycle is currently running. */
  isRunning(): boolean {
    return this.started && !this.closed;
  }

  /**
   * Stop the current subscription without closing the transport permanently,
   * so `start()` can resume it later (used when no pairing window is open
   * and no phone is authorized).
   */
  stopSubscription(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.started = false;
    this.resetSubscription('suspended');
  }

  async send(payload: unknown, recipientPublicKey: string, options: NostrSendOptions = {}): Promise<void> {
    if (this.closed || !this.started) throw new Error('Nostr signaling is not connected');
    if (!isPublicKey(recipientPublicKey)) throw new Error('Invalid recipient public key');

    const serialized = JSON.stringify(payload);
    if (!serialized) throw new Error('Unable to serialize Nostr payload');
    const conversationKey = nip44.utils.getConversationKey(this.options.identity.secretKey, recipientPublicKey);
    const content = nip44.encrypt(serialized, conversationKey);
    const event = finalizeEvent(
      {
        kind: options.kind ?? 20000,
        created_at: options.createdAt ?? Math.floor(Date.now() / 1000),
        tags: [...(options.tags ?? []), ['p', recipientPublicKey]],
        content
      },
      this.options.identity.secretKey
    );

    const results = await Promise.allSettled(
      this.pool.publish([...this.options.relays], event, { maxWait: 6000 })
    );
    if (results.every((result) => result.status === 'rejected')) {
      throw new Error('Unable to publish encrypted Nostr event');
    }
  }

  /** Queries a replaceable state event and feeds it through the same validation path. */
  async queryLatest(filter: Filter): Promise<NostrEvent | null> {
    if (this.closed || !this.started) throw new Error('Nostr signaling is not connected');
    const event = await this.pool.get([...this.options.relays], filter, { maxWait: 4000 });
    if (event) await this.handleEvent(event);
    return event;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.started = false;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.resetSubscription('closed');
    this.seenEventIds.clear();
    this.senderWindows.clear();
    this.options.onStatus?.('closed');
  }

  private consumeRateLimitToken(senderPublicKey: string): boolean {
    const windowMs = this.options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
    const maximum = this.options.maxEventsPerWindow ?? DEFAULT_MAX_EVENTS_PER_WINDOW;
    const now = Date.now();
    const cutoff = now - windowMs;
    const stamps = (this.senderWindows.get(senderPublicKey) ?? []).filter((stamp) => stamp > cutoff);
    if (stamps.length >= maximum) {
      this.senderWindows.set(senderPublicKey, stamps);
      return false;
    }
    stamps.push(now);
    if (this.senderWindows.size > 5_000) this.senderWindows.clear();
    this.senderWindows.set(senderPublicKey, stamps);
    return true;
  }

  private async handleEvent(event: NostrEvent): Promise<void> {
    try {
      if (this.closed || this.seenEventIds.has(event.id)) return;
      if (!verifyEvent(event)) return;
      this.seenEventIds.add(event.id);
      if (this.seenEventIds.size > MAX_REMEMBERED_EVENTS) {
        const oldest = this.seenEventIds.values().next().value;
        if (oldest) this.seenEventIds.delete(oldest);
      }
      if (event.content.length > (this.options.maxEncryptedContentLength ?? MAX_ENCRYPTED_CONTENT_LENGTH)) return;
      // Reject unknown senders and over-rate senders BEFORE any NIP-44 work.
      if (this.options.shouldAcceptSender && !this.options.shouldAcceptSender(event.pubkey)) return;
      if (!this.consumeRateLimitToken(event.pubkey)) return;

      const conversationKey = nip44.utils.getConversationKey(this.options.identity.secretKey, event.pubkey);
      const plaintext = nip44.decrypt(event.content, conversationKey);
      if (plaintext.length > (this.options.maxPlaintextLength ?? MAX_PLAINTEXT_LENGTH)) return;
      const payload = JSON.parse(plaintext) as unknown;
      await this.options.onMessage(payload, event.pubkey, event);
    } catch {
      // Invalid signatures, malformed events, and unauthenticated payloads are ignored.
    }
  }
}
