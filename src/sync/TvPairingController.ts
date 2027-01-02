import type { Event as NostrEvent } from 'nostr-tools/pure';
import { DEFAULT_PREFERENCES, mergePreferences } from '../core/preferences';
import { isFeatureEnabled, subscribeRemoteGate } from '../core/remoteGate';
import { loadOrCreateTvIdentity } from './identity';
import { NostrSignaling } from './NostrSignaling';
import {
  createPairingPayload,
  isNostrEnvelope,
  isPublicKey,
  isSyncMessage,
  NOSTR_MESSAGE_KIND,
  NOSTR_STATE_KIND,
  TV_STATE_D_TAG,
  type PairingPayload,
  type SyncMessage
} from './protocol';
import type { PairingStatus } from './PairingTypes';
import {
  emptyTvSyncState,
  loadTvSyncState,
  saveTvSyncState,
  type TvSyncState
} from './state';

export interface TvPairingControllerOptions {
  onMessage: (message: SyncMessage) => void;
  onState?: (state: TvSyncState) => void;
  onStatus?: (status: PairingStatus) => void;
  initialState?: TvSyncState;
}

const MAX_COMMAND_AGE_SECONDS = 300;
const DEFAULT_PAIR_TOKEN_TTL_MS = 60 * 60 * 1000; // 60 minutes

function tokensEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function hasTag(event: NostrEvent, name: string, value: string): boolean {
  return event.tags.some((tag) => tag[0] === name && tag[1] === value);
}

function isRecent(timestamp: number): boolean {
  const now = Math.floor(Date.now() / 1000);
  return timestamp >= now - MAX_COMMAND_AGE_SECONDS && timestamp <= now + MAX_COMMAND_AGE_SECONDS;
}

function isPhoneMessage(message: SyncMessage): boolean {
  return (
    message.type === 'command' ||
    message.type === 'play' ||
    message.type === 'favorites' ||
    message.type === 'profile' ||
    message.type === 'settings' ||
    message.type === 'state_request'
  );
}

/** TV-side Nostr identity, pairing authorization, and persistent state owner. */
export class TvPairingController {
  payload: PairingPayload;
  private readonly identity = loadOrCreateTvIdentity();
  private readonly signaling: NostrSignaling;
  private readonly statusListeners = new Set<(status: PairingStatus) => void>();
  private state: TvSyncState;
  private remotePublicKey: string | null = null;
  private pairTokenExpiresAt: number;
  private lastStateEventAt = 0;
  private status: PairingStatus = 'connecting';
  private started = false;
  private closed = false;
  private unsubscribeGate: (() => void) | null = null;

  constructor(private readonly options: TvPairingControllerOptions) {
    this.payload = createPairingPayload(this.identity.publicKey);
    this.pairTokenExpiresAt = Date.now() + DEFAULT_PAIR_TOKEN_TTL_MS;
    this.state = options.initialState ?? loadTvSyncState() ?? emptyTvSyncState();
    if (!this.state.settings) {
      this.state = { ...this.state, settings: { ...DEFAULT_PREFERENCES } };
    }
    this.signaling = new NostrSignaling({
      relays: this.payload.relays,
      identity: this.identity,
      onMessage: (payload, sender, event) => this.handleEvent(payload, sender, event),
      onStatus: (status) => {
        if (status === 'error') this.setStatus('error');
        if (status === 'closed') this.setStatus('closed');
        if (status === 'connecting') this.setStatus('connecting');
        if (status === 'connected') this.setStatus(this.remotePublicKey ? 'connected' : 'waiting');
      }
    });
  }

  subscribe(listener: (status: PairingStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => this.statusListeners.delete(listener);
  }

  getState(): TvSyncState {
    return {
      ...this.state,
      channels: [...this.state.channels],
      settings: this.state.settings ? { ...this.state.settings } : undefined
    };
  }

  /** Applies a TV-initiated state change without emitting a remote-state callback. */
  setLocalState(
    patch: Partial<Pick<TvSyncState, 'channels' | 'pseudonym' | 'settings'>>,
    persist = true
  ): void {
    const revision = Math.max(Date.now(), this.state.updatedAt + 1);
    this.updateState(patch, revision, false, persist);
    if (!this.closed) void this.publishState();
  }

  async start(): Promise<void> {
    if (this.started || this.closed) return;
    if (!isFeatureEnabled('remotePairing')) {
      this.setStatus('closed');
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
        '#p': [this.identity.publicKey]
      });
    } catch {
      this.setStatus('error');
    }
  }

  /**
   * Immediately disconnects any paired phone and rotates the QR pairing token
   * so previously photographed/shared QR codes can no longer control the TV.
   */
  revokePairing(): PairingPayload {
    this.remotePublicKey = null;
    this.payload = createPairingPayload(this.identity.publicKey);
    this.pairTokenExpiresAt = Date.now() + DEFAULT_PAIR_TOKEN_TTL_MS;
    if (!this.closed) this.setStatus('waiting');
    return this.payload;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unsubscribeGate?.();
    this.unsubscribeGate = null;
    this.signaling.close();
    this.remotePublicKey = null;
    this.statusListeners.clear();
  }

  private setStatus(status: PairingStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.options.onStatus?.(status);
    for (const listener of this.statusListeners) listener(status);
  }

  private async handleEvent(payload: unknown, senderPublicKey: string, event: NostrEvent): Promise<void> {
    if (this.closed || senderPublicKey === this.identity.publicKey || !isPublicKey(senderPublicKey)) return;
    if (event.kind !== NOSTR_MESSAGE_KIND && event.kind !== NOSTR_STATE_KIND) return;
    if (!hasTag(event, 'p', this.identity.publicKey)) return;
    if (!isRecent(event.created_at)) return;
    if (event.kind === NOSTR_STATE_KIND && !hasTag(event, 'd', TV_STATE_D_TAG)) return;
    if (!isNostrEnvelope(payload) || !isSyncMessage(payload.message) || !isPhoneMessage(payload.message)) return;

    const message = payload.message;
    // Reject expired QR pairing tokens so a past visitor cannot keep controlling
    // the TV remotely after leaving the room.
    if (Date.now() > this.pairTokenExpiresAt) {
      if (this.remotePublicKey !== null) {
        this.remotePublicKey = null;
        this.setStatus('waiting');
      }
      return;
    }
    // Constant-time capability check required for every incoming phone message.
    if (!tokensEqual(payload.token, this.payload.pairToken)) return;
    // Lock the active session to the first paired phone until explicitly revoked.
    if (this.remotePublicKey !== null && this.remotePublicKey !== senderPublicKey) return;
    const isNewPair = this.remotePublicKey !== senderPublicKey;
    if (isNewPair) {
      this.remotePublicKey = senderPublicKey;
      this.setStatus('connected');
    } else {
      this.setStatus('connected');
    }

    let shouldPublishState = isNewPair || message.type === 'state_request';
    if (message.type === 'favorites' || message.type === 'profile' || message.type === 'settings') {
      if (message.updatedAt < this.state.updatedAt) {
        // Return the authoritative state so a stale phone cannot display a
        // rejected favorites, profile, or settings change as applied.
        void this.publishState();
        return;
      }
      let patch: Partial<Pick<TvSyncState, 'channels' | 'pseudonym' | 'settings'>>;
      if (message.type === 'favorites') {
        patch = { channels: message.channels };
      } else if (message.type === 'profile') {
        patch = { pseudonym: message.pseudonym };
      } else {
        patch = {
          settings: mergePreferences(
            this.state.settings ?? DEFAULT_PREFERENCES,
            message.settings
          )
        };
      }
      this.updateState(patch, message.updatedAt);
      shouldPublishState = true;
    } else if (message.type === 'command' || message.type === 'play') {
      this.options.onMessage(message);
    } else if (message.type !== 'state_request') {
      return;
    }

    if (shouldPublishState) void this.publishState();
  }

  private updateState(
    patch: Partial<Pick<TvSyncState, 'channels' | 'pseudonym' | 'settings'>>,
    revision: number,
    notify = true,
    persist = true
  ): void {
    this.state = {
      ...this.state,
      ...patch,
      updatedAt: Math.max(revision, this.state.updatedAt + 1)
    };
    if (persist) saveTvSyncState(this.state);
    if (notify) this.options.onState?.(this.getState());
  }

  private async publishState(): Promise<void> {
    const recipient = this.remotePublicKey;
    if (this.closed || !recipient) return;
    const createdAt = Math.max(Math.floor(Date.now() / 1000), this.lastStateEventAt + 1);
    this.lastStateEventAt = createdAt;
    const message: SyncMessage = {
      type: 'state',
      channels: this.state.channels,
      pseudonym: this.state.pseudonym,
      updatedAt: this.state.updatedAt,
      settings: this.state.settings
    };
    try {
      await this.signaling.send(
        { token: this.payload.pairToken, message },
        recipient,
        { kind: NOSTR_STATE_KIND, tags: [['d', TV_STATE_D_TAG]], createdAt }
      );
    } catch {
      if (!this.closed) this.setStatus('error');
    }
  }
}
