import type { LiveChannel } from '../core/iptvApi';
import type { RemoteCommand, SyncMessage } from './protocol';

export interface TvCommandHandlers {
  onNavigate: (direction: Exclude<RemoteCommand, 'select' | 'back' | 'home' | 'volume_up' | 'volume_down' | 'mute' | 'search'>) => void;
  onSelect: () => void;
  onBack: () => void;
  onHome: () => void;
  onSearch: (query: string) => void;
  onPlay: (channel: LiveChannel) => void;
  onVolume: (delta: number) => void;
  onMute: () => void;
}

/** Applies authorized remote commands; persistent state is handled by TvPairingController. */
export function handleTvSyncMessage(message: SyncMessage, handlers: TvCommandHandlers): void {
  if (message.type === 'play') {
    handlers.onPlay(message.channel);
    return;
  }
  if (message.type !== 'command') return;

  switch (message.command) {
    case 'left':
    case 'right':
    case 'up':
    case 'down':
      handlers.onNavigate(message.command);
      break;
    case 'select':
      handlers.onSelect();
      break;
    case 'back':
      handlers.onBack();
      break;
    case 'home':
      handlers.onHome();
      break;
    case 'search':
      handlers.onSearch(message.value ?? '');
      break;
    case 'volume_up':
      handlers.onVolume(0.1);
      break;
    case 'volume_down':
      handlers.onVolume(-0.1);
      break;
    case 'mute':
      handlers.onMute();
      break;
  }
}
