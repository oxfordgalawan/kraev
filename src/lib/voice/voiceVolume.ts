"use client";

const STORAGE_KEY = "kraev-voice-volume";
export const VOICE_VOLUME_MIN = 0;
export const VOICE_VOLUME_MAX = 2;
export const DEFAULT_VOICE_VOLUME = 1;

let currentVolume = DEFAULT_VOICE_VOLUME;
const playing = new Set<HTMLAudioElement>();

function clamp(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_VOICE_VOLUME;
  return Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, v));
}

export function readStoredVoiceVolume(): number {
  if (typeof window === "undefined") return DEFAULT_VOICE_VOLUME;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_VOICE_VOLUME;
    return clamp(Number(raw));
  } catch {
    return DEFAULT_VOICE_VOLUME;
  }
}

export function getVoiceVolume(): number {
  return currentVolume;
}

export function setVoiceVolume(value: number, persist = true): void {
  currentVolume = clamp(value);
  if (persist && typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, String(currentVolume));
    } catch {
      /* ignore */
    }
  }
  for (const el of playing) el.volume = Math.min(1, currentVolume);
}

export function initVoiceVolume(): number {
  setVoiceVolume(readStoredVoiceVolume(), false);
  return currentVolume;
}

export function trackAudioVolume(audio: HTMLAudioElement): () => void {
  playing.add(audio);
  return () => playing.delete(audio);
}

export async function createVoiceAudio(blob: Blob): Promise<{ audio: HTMLAudioElement; release: () => void }> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.volume = Math.min(1, currentVolume);
  playing.add(audio);
  return {
    audio,
    release: () => {
      playing.delete(audio);
      URL.revokeObjectURL(url);
    },
  };
}