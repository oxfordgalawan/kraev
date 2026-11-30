"use client";

import { getVoiceVolume, trackAudioVolume } from "@/lib/voice/voiceVolume";

export const CHIME_LEAD_MS = 400;

const CHIME_URL = "/sfx/pickup-chime.wav";

let chimeUrlPromise: Promise<string> | null = null;
let activeChime: { audio: HTMLAudioElement; release: () => void } | null = null;

export function preloadChime(): Promise<string> {
  if (!chimeUrlPromise) {
    chimeUrlPromise = fetch(CHIME_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Chime missing (HTTP ${res.status})`);
        return res.blob();
      })
      .then((blob) => URL.createObjectURL(blob))
      .catch((err) => {
        chimeUrlPromise = null;
        throw err;
      });
  }
  return chimeUrlPromise;
}

export function stopChime(): void {
  if (!activeChime) return;
  const { audio, release } = activeChime;
  activeChime = null;
  release();
  try {
    audio.pause();
  } catch {
    /* ignore */
  }
}

export async function playChimeLead(): Promise<void> {
  if (typeof window === "undefined") return;
  if (getVoiceVolume() <= 0) return;

  let url: string;
  try {
    url = await preloadChime();
  } catch {
    await new Promise((r) => setTimeout(r, CHIME_LEAD_MS));
    return;
  }

  stopChime();
  const audio = new Audio(url);
  audio.volume = Math.min(1, getVoiceVolume());
  const untrack = trackAudioVolume(audio);
  const entry = { audio, release: () => { untrack(); if (activeChime === entry) activeChime = null; } };
  activeChime = entry;
  audio.addEventListener("ended", entry.release, { once: true });
  audio.addEventListener("error", entry.release, { once: true });

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, CHIME_LEAD_MS);
    audio.addEventListener("ended", finish, { once: true });
    audio.addEventListener("error", finish, { once: true });
    void audio.play().catch(finish);
  });
}