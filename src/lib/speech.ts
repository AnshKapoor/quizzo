// Text-to-speech: the Web Speech API in browsers and the desktop app, and Android's own speech engine
// (through a Capacitor plugin) in the phone app, whose WebView has no speechSynthesis.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const LOCALES: Record<string, string> = { de: 'de-DE', en: 'en-US', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' };

const isNative = () => Capacitor.isNativePlatform();

export const canSpeak = () => isNative() || (typeof window !== 'undefined' && 'speechSynthesis' in window);

function stopSpeaking(): void {
  if (isNative()) void TextToSpeech.stop().catch(() => {});
  else if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel();
}

export function speak(text: string, lang: string, rate = 0.9): void {
  if (!canSpeak() || !text.trim()) return;
  const locale = LOCALES[lang] ?? lang;
  if (isNative()) {
    // A new word replaces the one still being read (the plugin's default queue strategy is "flush").
    void TextToSpeech.speak({ text, lang: locale, rate, pitch: 1, volume: 1 }).catch(() => {});
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
  if (voice) u.voice = voice;
  u.rate = rate;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// ---- "read each word when it is placed" in word-order cards: a per-device switch ----
// Kept on this device only (not in the library or its backups): muting the phone on a train shouldn't mute the desktop.

const MUTE_KEY = 'quizzo.wordSound.muted';
const muteListeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

let muted = readMuted();

export const wordsMuted = () => muted;

export function setWordsMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* private mode: the choice lasts until the app is closed */
  }
  if (value) stopSpeaking();
  muteListeners.forEach((l) => l());
}

export function subscribeWordsMuted(listener: () => void): () => void {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}
