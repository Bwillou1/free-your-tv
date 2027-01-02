import type { Event as NostrEvent } from 'nostr-tools/pure';
import type { Filter } from 'nostr-tools/filter';
import { DEFAULT_NOSTR_RELAYS } from '../config/relays';
import { DEFAULT_PREFERENCES, mergePreferences } from '../core/preferences';
import { getRemoteRelays, getTimingPolicy, isFeatureEnabled, subscribeRemoteGate } from '../core/remoteGate';
import { loadOrCreateTvIdentity } from './identity';
import { NostrSignaling } from './NostrSignaling';
import {
  buildCurrentPairingPayload,
  getActivePairToken,
  issuePairToken,
  pairTokenEquals,
  revokePairToken,
  isNostrEnvelope,
  isPublicKey,
  isSyncMessage,
  NOSTR_MESSAGE_KIND,
  NOSTR_STATE_KIND,
  TV_STATE_D_TAG,
  type PairingPayload,
  type SyncMessage
} from './protocol';
import { secureStorage } from './secureStorage';
import type { PairingStatus } from './PairingTypes';
import {
  emptyTvSyncState,
  loadTvSyncState,
  saveTvSyncState,
  toStoredChannelMeta,
  type TvSyncState
} from './state';

export interface TvPairingControllerOptions {
  onMessage: (message: SyncMessage) => void;
  onState?: (state: TvSyncState) => void;
  onStatus?: (status: PairingStatus) => void;
  initialState?: TvSyncState;
}

/** A phone that presented a valid pairing token and awaits on-TV consent. */
export interface PendingPairingRequest {
  publicKey: string;
  receivedAt: number;
}

interface StoredAuthorizedRemote {
  publicKey: string;
  pairToken: string;
  pairedAt: number;
}

interface InternalPendingRequest extends PendingPairingRequest {
  pairToken: string;
}

const AUTHORIZED_REMOTE_STORAGE_KEY = 'fytv_tv_authorized_remote_v1';
const MAX_COMMAND_PLAINTEXT_LENGTH = 16_384;
const MAX_STATE_PLAINTEXT_LENGTH = 65_535;

function hasTag(event: NostrEvent, name: string, value: string): boolean {
  return event.tags.some((tag) => tag[0] === name && tag[1] === value);
}

function isRecent(timestamp: number): boolean {
  const now = Math.floor(Date.now() / 1000);
  const maxAge = Math.min(3600, Math.max(30, getTimingPolicy().maxCommandAgeSeconds || 300));
  return timestamp >= now - maxAge && timestamp <= now + maxAge;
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

function loadAuthorizedRemote(): StoredAuthorizedRemote | null {
  try {
    const raw = secureStorage.getItem(AUTHORIZED_REMOTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthorizedRemote>;
    if (
      typeof parsed.publicKey !== 'string' ||
      !isPublicKey(parsed.publicKey) ||
      typeof parsed.pairToken !== 'string' ||
      parsed.pairToken.length === 0
    ) {
      return null;
    }
    return {
      publicKey: parsed.publicKey,
      pairToken: parsed.pairToken,
      pairedAt: typeof parsed.pairedAt === 'number' ? parsed.pairedAt : 0
    };
  } catch {
    return null;
  }
}

function saveAuthorizedRemote(remote: StoredAuthorizedRemote): void {
  secureStorage.setItem(AUTHORIZED_REMOTE_STORAGE_KEY, JSON.stringify(remote));
}

function clearAuthorizedRemote(): void {
  secureStorage.removeItem(AUTHORIZED_REMOTE_STORAGE_KEY);
}

/**
 * TV-side Nostr identity, pairing authorization, and persistent state owner.
 *
 * Security model (F1/F8):
 * - Relays are only subscribed while a pairing window is explicitly open or
 *   while a phone is already authorized (single active pairing).
 * - A valid pairing token never registers a phone by itself: it only creates
 *   a pending request that must be accepted on this TV screen, bound to the
 *   presenting public key.
 * - The bootstrap token is ephemeral, has a real TTL, is rotated on every
 *   pairing-window open, and is revoked on close/expiry.
 */
export class TvPairingController {
  private readonly identity = loadOrCreateTvIdentity();
  private readonly relays: readonly string[];
  private readonly signaling: NostrSignaling;
  private readonly statusListeners = new Set<(status: PairingStatus) => void>();
  private readonly pendingListeners = new Set<(request: PendingPairingRequest | null) => void>();
  private readonly payloadListeners = new Set<(payload: PairingPayload) => void>();
  private state: TvSyncState;
  private authorizedRemote: StoredAuthorizedRemote | null = null;
  private remotePublicKey: string | null = null;
  private contactedAuthorized = false;
  private pairingWindowOpen = false;
  private pendingRequest: InternalPendingRequest | null = null;
  private readonly blockedSenders = new Set<string>();
  private tokenExpiryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastStateEventAt = 0;
  private status: PairingStatus = 'connecting';
  private started = false;
  private suspended = false;
  private closed = false;
  private unsubscribeGate: (() => void) | null = null;

  constructor(private readonly options: TvPairingControllerOptions) {
    const remoteRelays = getRemoteRelays();
    this.relays = remoteRelays.length > 0 ? [...remoteRelays] : DEFAULT_NOSTR_RELAYS;
    this.authorizedRemote = loadAuthorizedRemote();
    this.state = options.initialState ?? loadTvSyncState() ?? emptyTvSyncState();
    if (!this.state.settings) {
      this.state = { ...this.state, settings: { ...DEFAULT_PREFERENCES } };
    }
    this.signaling = new NostrSignaling({
      relays: this.relays,
      identity: this.identity,
      onMessage: (payload, sender, event) => this.handleEvent(payload, sender, event),
      shouldAcceptSender: (sender) => this.shouldAcceptSender(sender),
      onStatus: (status) => {
        if (status === 'error') this.setStatus('error');
        if (status === 'closed') this.setStatus('closed');
        if (status === 'connecting') this.setStatus('connecting');
        if (status === 'connected') this.setStatus(this.contactedAuthorized ? 'connected' : 'waiting');
      }
    });
  }

  /** Current pairing payload; the token is only exposed while a pairing window is open. */
  get payload(): PairingPayload {
    const current = buildCurrentPairingPayload(this.identity.publicKey, this.relays);
    if (this.pairingWindowOpen) return current;
    return { ...current, pairToken: '', issuedAt: undefined, expiresAt: undefined };
  }

  subscribe(listener: (status: PairingStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => this.statusListeners.delete(listener);
  }

  subscribePairingRequests(listener: (request: PendingPairingRequest | null) => void): () => void {
    this.pendingListeners.add(listener);
    listener(this.getPendingRequest());
    return () => this.pendingListeners.delete(listener);
  }

  subscribePairingPayload(listener: (payload: PairingPayload) => void): () => void {
    this.payloadListeners.add(listener);
    listener(this.payload);
    return () => this.payloadListeners.delete(listener);
  }

  getPendingRequest(): PendingPairingRequest | null {
    return this.pendingRequest
      ? { publicKey: this.pendingRequest.publicKey, receivedAt: this.pendingRequest.receivedAt }
      : null;
  }

  getAuthorizedPublicKey(): string | null {
    return this.authorizedRemote?.publicKey ?? null;
  }

  hasAuthorizedRemote(): boolean {
    return this.authorizedRemote !== null;
  }

  isPairingWindowOpen(): boolean {
    return this.pairingWindowOpen;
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

  /**
   * Start listening only when a phone is already authorized (F8). With no
   * authorized phone this is a no-op until a pairing window is opened.
   */
  async start(): Promise<void> {
    if (this.closed) return;
    await this.ensureStarted();
    if (this.authorizedRemote && !this.pairingWindowOpen) {
      await this.syncSignaling();
    }
  }

  /**
   * Open an explicit pairing window: issue a fresh TTL-bound token, start
   * listening for a presenting phone, and wait for on-TV consent.
   */
  openPairingWindow(): PairingPayload {
    if (this.closed) return this.payload;
    this.pairingWindowOpen = true;
    this.pendingRequest = null;
    this.notifyPending();
    issuePairToken();
    this.scheduleTokenExpiry();
    this.notifyPayload();
    void this.ensureStarted()
      .then(() => this.syncSignaling())
      .catch(() => {
        if (!this.closed) this.setStatus('error');
      });
    return this.payload;
  }

  /** Close the pairing window: revoke the bootstrap token and any pending request. */
  closePairingWindow(): void {
    if (this.closed) return;
    if (!this.pairingWindowOpen && !this.pendingRequest) return;
    this.pairingWindowOpen = false;
    this.clearTokenExpiryTimer();
    revokePairToken();
    this.pendingRequest = null;
    this.notifyPending();
    this.notifyPayload();
    if (this.authorizedRemote) {
      void this.syncSignaling().catch(() => undefined);
      this.setStatus(this.contactedAuthorized ? 'connected' : 'waiting');
    } else {
      this.signaling.stopSubscription();
      this.setStatus('waiting');
    }
  }

  /** Revoke the authorized phone entirely (settings): forget key + bound token. */
  revokePairing(): void {
    this.authorizedRemote = null;
    clearAuthorizedRemote();
    this.remotePublicKey = null;
    this.contactedAuthorized = false;
    this.blockedSenders.clear();
    this.pendingRequest = null;
    this.pairingWindowOpen = false;
    this.clearTokenExpiryTimer();
    revokePairToken();
    this.signaling.stopSubscription();
    this.notifyPending();
    this.notifyPayload();
    this.setStatus('closed');
  }

  /** Accept the pending phone (bound to the token it presented) on this TV. */
  acceptPendingPairing(): boolean {
    const pending = this.pendingRequest;
    if (!pending || this.closed) return false;
    this.authorizedRemote = {
      publicKey: pending.publicKey,
      pairToken: pending.pairToken,
      pairedAt: Date.now()
    };
    saveAuthorizedRemote(this.authorizedRemote);
    this.remotePublicKey = pending.publicKey;
    this.contactedAuthorized = true;
    this.pendingRequest = null;
    this.notifyPending();
    this.setStatus('connected');
    void this.publishState();
    return true;
  }

  /** Reject the pending phone and ignore further requests from it this session. */
  rejectPendingPairing(): void {
    if (this.pendingRequest) {
      this.blockedSenders.add(this.pendingRequest.publicKey);
    }
    this.pendingRequest = null;
    this.notifyPending();
  }

  /** Suspend relay subscriptions and retry timers while the app is hidden. */
  sleep(): void {
    if (this.closed) return;
    this.suspended = true;
    this.signaling.stopSubscription();
  }

  /** Resume relay subscriptions after the app becomes visible again. */
  wake(): void {
    if (this.closed) return;
    this.suspended = false;
    void this.ensureStarted()
      .then(() => this.syncSignaling())
      .catch(() => {
        if (!this.closed) this.setStatus('error');
      });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unsubscribeGate?.();
    this.unsubscribeGate = null;
    this.clearTokenExpiryTimer();
    revokePairToken();
    this.pairingWindowOpen = false;
    this.pendingRequest = null;
    this.signaling.close();
    this.remotePublicKey = null;
    this.statusListeners.clear();
    this.pendingListeners.clear();
    this.payloadListeners.clear();
  }

  private async ensureStarted(): Promise<void> {
    if (this.started || this.suspended || this.closed) return;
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
    if (this.authorizedRemote || this.pairingWindowOpen) {
      await this.syncSignaling();
    }
  }

  private buildFilter(): Filter {
    return {
      kinds: [NOSTR_MESSAGE_KIND, NOSTR_STATE_KIND],
      '#p': [this.identity.publicKey],
      ...(this.authorizedRemote && !this.pairingWindowOpen
        ? { authors: [this.authorizedRemote.publicKey] }
        : {})
    };
  }

  private async syncSignaling(): Promise<void> {
    if (this.suspended || this.closed || !isFeatureEnabled('remotePairing')) return;
    if (!this.authorizedRemote && !this.pairingWindowOpen) {
      this.signaling.stopSubscription();
      return;
    }
    const filter = this.buildFilter();
    try {
      if (this.signaling.isRunning()) {
        await this.signaling.updateFilter(filter);
      } else {
        await this.signaling.start(filter);
      }
    } catch {
      if (!this.closed) this.setStatus('error');
    }
  }

  private shouldAcceptSender(senderPublicKey: string): boolean {
    if (senderPublicKey === this.identity.publicKey) return false;
    if (this.authorizedRemote && senderPublicKey === this.authorizedRemote.publicKey) return true;
    // Outside an open pairing window, unknown senders are dropped before
    // decryption (F8) — relays are not even subscribed in that state, and
    // after authorization the filter only admits the authorized author.
    if (!this.pairingWindowOpen) return false;
    if (this.blockedSenders.has(senderPublicKey)) return false;
    if (this.authorizedRemote) return false; // single active pairing
    if (!getActivePairToken()) return false;
    return true;
  }

  private setStatus(status: PairingStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.options.onStatus?.(status);
    for (const listener of this.statusListeners) listener(status);
  }

  private notifyPending(): void {
    const request = this.getPendingRequest();
    for (const listener of this.pendingListeners) listener(request);
  }

  private notifyPayload(): void {
    const payload = this.payload;
    for (const listener of this.payloadListeners) listener(payload);
  }

  private clearTokenExpiryTimer(): void {
    if (this.tokenExpiryTimer) {
      clearTimeout(this.tokenExpiryTimer);
      this.tokenExpiryTimer = null;
    }
  }

  private scheduleTokenExpiry(): void {
    this.clearTokenExpiryTimer();
    const active = getActivePairToken();
    if (!active) return;
    const delay = Math.max(0, Math.min(active.expiresAt - Date.now(), 2_147_483_647));
    this.tokenExpiryTimer = setTimeout(() => {
      this.tokenExpiryTimer = null;
      revokePairToken();
      this.pendingRequest = null;
      this.notifyPending();
      if (this.pairingWindowOpen && !this.closed) {
        // Rotate into a fresh token so the on-screen QR stays usable.
        issuePairToken();
        this.scheduleTokenExpiry();
        this.notifyPayload();
      } else {
        this.notifyPayload();
        void this.syncSignaling().catch(() => undefined);
      }
    }, delay);
  }

  private async handleEvent(payload: unknown, senderPublicKey: string, event: NostrEvent): Promise<void> {
    if (this.closed || senderPublicKey === this.identity.publicKey || !isPublicKey(senderPublicKey)) return;
    if (event.kind !== NOSTR_MESSAGE_KIND && event.kind !== NOSTR_STATE_KIND) return;
    if (!hasTag(event, 'p', this.identity.publicKey)) return;
    if (!isRecent(event.created_at)) return;
    if (event.kind === NOSTR_STATE_KIND && !hasTag(event, 'd', TV_STATE_D_TAG)) return;
    if (!isNostrEnvelope(payload) || !isSyncMessage(payload.message) || !isPhoneMessage(payload.message)) return;

    const message = payload.message;
    // Bound command plaintext; bulk state messages get the NIP-44 ceiling.
    const serializedLength = JSON.stringify(message).length;
    const isLightweight =
      message.type === 'command' || message.type === 'play' || message.type === 'state_request';
    if (serializedLength > (isLightweight ? MAX_COMMAND_PLAINTEXT_LENGTH : MAX_STATE_PLAINTEXT_LENGTH)) return;

    const authorized = this.authorizedRemote;
    const isAuthorizedSender = authorized !== null && senderPublicKey === authorized.publicKey;

    if (!isAuthorizedSender) {
      // New-device path: a valid token only creates a consent request.
      // Nothing is executed and no phone is registered before on-TV approval.
      if (!this.pairingWindowOpen) return;
      if (authorized) return; // single active pairing — revoke first
      if (this.blockedSenders.has(senderPublicKey)) return;
      const active = getActivePairToken();
      if (!active || !pairTokenEquals(payload.token, active.token)) return;
      if (this.pendingRequest && this.pendingRequest.publicKey !== senderPublicKey) return;
      if (!this.pendingRequest) {
        this.pendingRequest = {
          publicKey: senderPublicKey,
          pairToken: payload.token,
          receivedAt: Date.now()
        };
        this.notifyPending();
      }
      return;
    }

    // Authorized path: accept the token bound at consent time, or a fresh
    // token issued while the pairing window is open.
    const active = getActivePairToken();
    const tokenAccepted =
      pairTokenEquals(payload.token, authorized.pairToken) ||
      (active !== null && pairTokenEquals(payload.token, active.token));
    if (!tokenAccepted) return;

    const isFirstContact = !this.contactedAuthorized;
    this.remotePublicKey = senderPublicKey;
    this.contactedAuthorized = true;
    this.setStatus('connected');

    let shouldPublishState = isFirstContact || message.type === 'state_request';
    if (message.type === 'favorites' || message.type === 'profile' || message.type === 'settings') {
      if (message.updatedAt <= this.state.updatedAt) {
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
    const currentRevision =
      Number.isSafeInteger(this.state.updatedAt) && this.state.updatedAt >= 0
        ? this.state.updatedAt
        : 0;
    const proposedRevision =
      Number.isSafeInteger(revision) && revision >= 0 ? revision : currentRevision;
    const revisionCeiling = Date.now() + 5 * 60_000;
    const boundedRevision = Math.min(proposedRevision, revisionCeiling);
    const nextRevision =
      boundedRevision > currentRevision
        ? boundedRevision
        : currentRevision < revisionCeiling
          ? currentRevision + 1
          : currentRevision;
    const normalizedPatch: typeof patch = patch.channels
      ? {
          ...patch,
          channels: patch.channels
            .slice(0, 100)
            .map((channel) => toStoredChannelMeta(channel))
        }
      : patch;
    this.state = {
      ...this.state,
      ...normalizedPatch,
      updatedAt: nextRevision
    };
    if (persist) saveTvSyncState(this.state);
    if (notify) this.options.onState?.(this.getState());
  }

  private async publishState(): Promise<void> {
    // Only publish after the authorized phone has actually contacted us in
    // this session (acceptPendingPairing sets the flag before publishing).
    const recipient = this.contactedAuthorized
      ? (this.remotePublicKey ?? this.authorizedRemote?.publicKey ?? null)
      : null;
    if (this.closed || !recipient) return;
    const boundToken =
      this.authorizedRemote && recipient === this.authorizedRemote.publicKey
        ? this.authorizedRemote.pairToken
        : getActivePairToken()?.token ?? '';
    if (!boundToken) return;
    const createdAt = Math.max(Math.floor(Date.now() / 1000), this.lastStateEventAt + 1);
    this.lastStateEventAt = createdAt;
    const message: SyncMessage = {
      type: 'state',
      channels: this.state.channels.map((channel) => ({
        id: channel.id,
        name: channel.name,
        ...(channel.category ? { category: channel.category } : {})
      })),
      pseudonym: this.state.pseudonym,
      updatedAt: this.state.updatedAt,
      settings: this.state.settings
    };
    try {
      await this.signaling.send(
        { token: boundToken, message },
        recipient,
        { kind: NOSTR_STATE_KIND, tags: [['d', TV_STATE_D_TAG]], createdAt }
      );
    } catch {
      if (!this.closed) this.setStatus('error');
    }
  }
}
