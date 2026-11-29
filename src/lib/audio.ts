// Audio on cards: a recording or an uploaded clip (e.g. a native speaker saying the word).
//
// A clip is stored exactly like a picture: once in `Library.images`, named by a fingerprint of its content,
// and the card holds the short `img:<id>` reference. That is why backups, the backup file, merging and the
// Google Sheet need no separate path for sound. Deck files carry the clip inline as a data URL.

/** Longest recording, in seconds (about 1.2 MB at the quality used). */
export const MAX_RECORD_SECONDS = 300;
/** Largest clip accepted, in KB of audio data. */
export const MAX_AUDIO_KB = 2048;
const BITS_PER_SECOND = 32_000;

/** A card's audio: a data URL, an https link, or (inside the library) an `img:<id>` reference. */
export function isAudioSource(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^(data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$|https:\/\/\S+$|img:[0-9a-z-]+$)/.test(v)
  );
}

/** Rough size of a stored clip in KB. */
export const audioKb = (src: string) => Math.round((src.length * 3) / 4 / 1024);

/** A clip as a data URL without codec parameters (`data:audio/webm;base64,…`), or an error for files that don't fit. */
export async function audioToDataUrl(file: Blob): Promise<string> {
  if (!file.type.startsWith('audio/')) throw new Error('This file is not an audio file.');
  if (file.size > MAX_AUDIO_KB * 1024)
    throw new Error(`This clip is ${Math.round(file.size / 1024)} KB. The limit is ${MAX_AUDIO_KB} KB; trim it or use a shorter one.`);
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('The audio file could not be read.'));
    r.readAsDataURL(file);
  });
  return url.replace(/^data:([^;,]+)(?:;[^,]*?)?;base64,/, 'data:$1;base64,');
}

export const canRecord = () =>
  typeof window !== 'undefined' &&
  typeof MediaRecorder !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia;

export interface Recording {
  /** Ends the recording and returns the clip. */
  stop: () => Promise<Blob>;
  /** Ends the recording and throws it away. */
  cancel: () => void;
}

/** Starts recording from the microphone (asks for permission the first time). Rejects when it is refused. */
export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) =>
    MediaRecorder.isTypeSupported(m),
  );
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: BITS_PER_SECOND });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const release = () => stream.getTracks().forEach((t) => t.stop());
  rec.start();
  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        rec.onstop = () => {
          release();
          resolve(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }));
        };
        if (rec.state !== 'inactive') rec.stop();
        else rec.onstop?.(new Event('stop'));
      }),
    cancel: () => {
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
      release();
    },
  };
}

let current: HTMLAudioElement | null = null;

/** Plays a clip from the start, stopping whatever played before. */
export function playAudio(src: string): void {
  stopAudio();
  current = new Audio(src);
  void current.play().catch(() => {});
}

export function stopAudio(): void {
  current?.pause();
  current = null;
}
