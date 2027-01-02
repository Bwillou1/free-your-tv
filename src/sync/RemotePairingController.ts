import type { Event as NostrEvent } from 'nostr-tools/pure';
import { isFeatureEnabled, subscribeRemoteGate } from '../core/remoteGate';
import { createNostrIdentity } from './identity';
import { NostrSignaling } from './NostrSignaling';
import {
  isNostrEnvelope,
  isSyncMessage,
  NOSTR_MESSAGE_KIND,
  NOSTR_STATE_KIND,
  TV_STATE_D_TAG,
  type PairingPayload,
  type SyncMessage
} from './protocol';
import type { PairingStatus } from './PairingTypes';

export interface RemotePairingControllerOptions {
  onMessage: (message: SyncMessage) => void;
  onStatus?: (status: PairingStatus) => void;
}

const MAX_COMMAND_AGE_SECONDS = 300;

function hasTag(event: NostrEvent, name: string, value: string): boolean {
  return event.tags.some((tag) => tag[0] === name && tag[1] === value);
}

function isRecent(timestamp: number): boolean {
  const now = Math.floor(Date.now() / 1000);
  return timestamp >= now - MAX_COMMAND_AGE_SECONDS && timestamp <= now + MAX_COMMAND_AGE_SECONDS;
}

/** Phone-side ephemeral identity and NIP-44 Nostr synchronization client. */
export class RemotePairingController {
  // A new identity is generated for every scanned session; it is never persisted.
  private readonly identity = createNostrIdentity();
  private readonly signaling: NostrSignaling;
  private stateRequestTimer: number | null = null;
  private stateRequestInFlight = false;
  private stateRevision = 0;
  private hasAcceptedState = false;
  private connected = false;
  private started = false;
  private closed = false;
  private unsubscribeGate: (() => void) | null = null;

  constructor(
    private readonly payload: PairingPayload,
    private readonly options: RemotePairingControllerOptions
  ) {
    this.signaling = new NostrSignaling({
      relays: payload.relays,
      identity: this.identity,
      onMessage: (payload, sender, event) => this.handleEvent(payload, sender, event),
      onStatus: (status) => {
        if (status === 'error') {
          this.connected = false;
          this.options.onStatus?.('error');
          this.scheduleStateRequestRetry();
        }
        if (status === 'closed') {
          this.connected = false;
          this.clearStateRequestRetry();
          this.options.onStatus?.('closed');
        }
        if (status === 'connecting') this.options.onStatus?.('connecting');
        if (status === 'connected' && !this.connected) this.options.onStatus?.('waiting');
      }
    });
  }

  async start(): Promise<void> {
    if (this.started || this.closed) return;
    if (!isFeatureEnabled('remotePairing')) {
      this.connected = false;
      this.options.onStatus?.('closed');
      return;
    }
    this.started = true;
    this.unsubscribeGate = subscribeRemoteGate(() => {
      if (!isFeatureEnabled('remotePairing') && !this.closed) {
        this.close();
      }
    });
    try {
      await this.signaling.start({
        kinds: [NOSTR_MESSAGE_KIND, NOSTR_STATE_KIND],
        authors: [this.payload.tvPublicKey],
        '#p': [this.identity.publicKey]
      });
      await this.requestState();
      this.scheduleStateRequestRetry();
    } catch (error) {
      this.connected = false;
      this.options.onStatus?.('error');
      this.scheduleStateRequestRetry();
      throw error;
    }
  }

  send(message: SyncMessage): Promise<void> {
    if (this.closed || !this.connected) {
      return Promise.reject(new Error('The TV session is not connected'));
    }

    let outgoing = message;
    if (message.type === 'favorites' || message.type === 'profile' || message.type === 'settings') {
      const now = Date.now();
      const revisionCeiling = now + 5 * 60_000;
      if (!Number.isSafeInteger(this.stateRevision) || this.stateRevision >= revisionCeiling) {
        return Promise.reject(new Error('The TV sync revision is out of range; reconnect to resync'));
      }
      let updatedAt = Math.max(message.updatedAt, this.stateRevision + 1);
      if (!Number.isSafeInteger(updatedAt) || updatedAt > revisionCeiling) {
        updatedAt = Math.min(revisionCeiling, Math.max(now, this.stateRevision + 1));
      }
      if (updatedAt <= this.stateRevision) {
        return Promise.reject(new Error('The TV sync revision is out of range; reconnect to resync'));
      }
      // Reserve the revision locally so rapid successive sends stay strictly
      // monotonic even before the TV echoes the updated state back.
      this.stateRevision = updatedAt;
      outgoing = { ...message, updatedAt };
    }
    const isStateUpdate =
      outgoing.type === 'favorites' || outgoing.type === 'profile' || outgoing.type === 'settings';
    return this.signaling
      .send(
        { token: this.payload.pairToken, message: outgoing },
        this.payload.tvPublicKey,
        {
          kind: isStateUpdate ? NOSTR_STATE_KIND : NOSTR_MESSAGE_KIND,
          tags: isStateUpdate ? [['d', TV_STATE_D_TAG]] : []
        }
      )
      .catch((error: unknown) => {
        if (!this.closed) {
          this.connected = false;
          this.options.onStatus?.('error');
          this.scheduleStateRequestRetry();
        }
        throw error;
      });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.connected = false;
    this.unsubscribeGate?.();
    this.unsubscribeGate = null;
    this.clearStateRequestRetry();
    this.signaling.close();
  }

  private async requestState(): Promise<void> {
    if (this.closed || this.stateRequestInFlight) return;
    this.stateRequestInFlight = true;
    try {
      try {
        await this.signaling.send(
          { token: this.payload.pairToken, message: { type: 'state_request' } satisfies SyncMessage },
          this.payload.tvPublicKey,
          { kind: NOSTR_MESSAGE_KIND }
        );
      } catch {
        // The retry timer and relay query below cover a temporarily unavailable relay.
      }
      try {
        await this.signaling.queryLatest({
          kinds: [NOSTR_STATE_KIND],
          authors: [this.payload.tvPublicKey],
          '#d': [TV_STATE_D_TAG],
          '#p': [this.identity.publicKey]
        });
      } catch {
        // Live subscriptions will deliver the state when a relay becomes available.
      }
    } finally {
      this.stateRequestInFlight = false;
    }
  }

  private scheduleStateRequestRetry(): void {
    if (this.closed || this.connected || this.stateRequestTimer !== null) return;
    this.stateRequestTimer = window.setInterval(() => {
      if (this.closed || this.connected) {
        this.clearStateRequestRetry();
        return;
      }
      void this.requestState();
    }, 3000);
  }

  private clearStateRequestRetry(): void {
    if (this.stateRequestTimer !== null) {
      window.clearInterval(this.stateRequestTimer);
      this.stateRequestTimer = null;
    }
  }

  private handleEvent(payload: unknown, senderPublicKey: string, event: NostrEvent): void {
    if (this.closed || senderPublicKey !== this.payload.tvPublicKey) return;
    if (event.kind !== NOSTR_MESSAGE_KIND && event.kind !== NOSTR_STATE_KIND) return;
    if (!hasTag(event, 'p', this.identity.publicKey)) return;
    if (event.kind === NOSTR_MESSAGE_KIND && !isRecent(event.created_at)) return;
    if (event.kind === NOSTR_STATE_KIND && !hasTag(event, 'd', TV_STATE_D_TAG)) return;
    if (!isNostrEnvelope(payload) || !isSyncMessage(payload.message)) return;
    if (payload.token !== this.payload.pairToken) return;

    const message = payload.message;
    if (message.type === 'state' && event.kind === NOSTR_STATE_KIND) {
      if (
        message.updatedAt < this.stateRevision ||
        (message.updatedAt === this.stateRevision && this.hasAcceptedState)
      ) {
        return;
      }
      this.stateRevision = message.updatedAt;
      this.hasAcceptedState = true;
      this.connected = true;
      this.clearStateRequestRetry();
      this.options.onStatus?.('connected');
      this.options.onMessage(message);
      return;
    }
    if (message.type === 'notice' && event.kind === NOSTR_MESSAGE_KIND) {
      this.options.onMessage(message);
    }
  }
}
