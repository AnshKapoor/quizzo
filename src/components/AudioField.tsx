import { useEffect, useRef, useState } from 'react';
import {
  audioKb,
  audioToDataUrl,
  canRecord,
  MAX_RECORD_SECONDS,
  playAudio,
  startRecording,
  stopAudio,
  type Recording,
} from '../lib/audio';
import { useImageSrc } from './ImageContext';
import { Field } from './common';

interface Props {
  label: string;
  value: string;
  onChange: (src: string) => void;
  help?: string;
}

/** Audio on a card: record with the microphone or choose a file. Shows Play, Replace and Remove. */
export function AudioField({ label, value, onChange, help }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const rec = useRef<Recording | null>(null);
  const src = useImageSrc(value);
  const recording = seconds !== null;

  // Leaving the editor while recording must release the microphone.
  useEffect(
    () => () => {
      rec.current?.cancel();
      stopAudio();
    },
    [],
  );

  const take = async (blob: Blob | null | undefined) => {
    if (!blob) return;
    setError(null);
    try {
      onChange(await audioToDataUrl(blob));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const stop = async () => {
    const r = rec.current;
    rec.current = null;
    setSeconds(null);
    if (r) await take(await r.stop());
  };

  const start = async () => {
    setError(null);
    try {
      rec.current = await startRecording();
      setSeconds(0);
    } catch {
      setError('The microphone could not be used. Allow microphone access, or choose an audio file instead.');
    }
  };

  // The recording ends by itself at the length limit.
  useEffect(() => {
    if (seconds === null) return;
    if (seconds >= MAX_RECORD_SECONDS) {
      void stop();
      return;
    }
    const t = setTimeout(() => setSeconds((s) => (s === null ? s : s + 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);

  return (
    <Field label={label} help={help} className="audio-field">
      <div className="row wrap audio-row">
        {recording ? (
          <button type="button" className="danger" onClick={stop}>
            ■ Stop · {seconds}s / {MAX_RECORD_SECONDS}s
          </button>
        ) : (
          <>
            {src && (
              <button type="button" className="play" onClick={() => playAudio(src)}>
                ▶ Play
              </button>
            )}
            {canRecord() && (
              <button type="button" onClick={start}>
                🎙 {value ? 'Record again' : 'Record'}
              </button>
            )}
            <button type="button" onClick={() => file.current?.click()}>
              📁 {value ? 'Replace file' : 'Choose a file'}
            </button>
            {value && (
              <button type="button" className="ghost danger" onClick={() => onChange('')}>
                Remove
              </button>
            )}
            {src?.startsWith('data:') && <small className="sub">{audioKb(src)} KB</small>}
            {value && !src && <small className="error">⚠ Audio missing</small>}
          </>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {error && <small className="error">⚠ {error}</small>}
    </Field>
  );
}
