import { useSyncExternalStore } from 'react';
import { canSpeak, setWordsMuted, subscribeWordsMuted, wordsMuted } from '../lib/speech';

/** Switches the spoken words of word-order cards on or off (remembered on this device). */
export function WordSoundToggle() {
  const muted = useSyncExternalStore(subscribeWordsMuted, wordsMuted);
  if (!canSpeak()) return null;
  return (
    <button
      type="button"
      className={`icon-btn sound-toggle ${muted ? 'muted' : ''}`}
      title={muted ? 'Words are silent. Tap to read them aloud' : 'Words are read aloud. Tap to mute'}
      aria-label={muted ? 'Unmute spoken words' : 'Mute spoken words'}
      aria-pressed={muted}
      onClick={() => setWordsMuted(!muted)}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}
