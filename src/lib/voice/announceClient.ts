"use client";

import {
  isAnnouncementAudioUnlocked,
  preloadPiperVoice,
  synthesizePiperSpeech,
} from "@/lib/voice/piperTts";
import { createVoiceAudio, getVoiceVolume } from "@/lib/voice/voiceVolume";
import { playChimeLead, stopChime } from "@/lib/voice/chime";

export type SpeakAnnouncementResult = "played" | "queued_unlock" | "skipped";

let activeAudio: HTMLAudioElement | null = null;
let activeSequenceId = 0;
const pendingTexts: string[] = [];

function stopActive(): void {
  if (!activeAudio) return;
  try {
    activeAudio.pause();
    activeAudio.removeAttribute("src");
    activeAudio.load();
  } catch {
    /* ignore */
  }
  activeAudio = null;
}

function speakViaSynthesis(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.volume = Math.min(1, getVoiceVolume());
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

async function playBlobAndWait(blob: Blob): Promise<void> {
  const { audio, release } = await createVoiceAudio(blob);
  return new Promise((resolve, reject) => {
    activeAudio = audio;
    const finish = (ok: boolean, err?: unknown) => {
      release();
      if (activeAudio === audio) activeAudio = null;
      if (ok) resolve();
      else reject(err instanceof Error ? err : new Error("Audio playback failed"));
    };
    audio.addEventListener("ended", () => finish(true), { once: true });
    audio.addEventListener("error", () => finish(false), { once: true });
    void audio.play().catch((err) => finish(false, err));
  });
}

function runSequence(text: string): void {
  cancelAnnouncement();
  const sequenceId = ++activeSequenceId;
  const trimmed = text.trim();
  if (!trimmed) return;

  void (async () => {
    const blobPromise = synthesizePiperSpeech(trimmed).catch(() => null);
    await playChimeLead();
    if (sequenceId !== activeSequenceId) return;
    try {
      const blob = await blobPromise;
      if (sequenceId !== activeSequenceId) return;
      if (blob) await playBlobAndWait(blob);
      else await speakViaSynthesis(trimmed);
    } catch (err) {
      console.warn("[voice] Piper failed, using browser voice", err);
      if (sequenceId !== activeSequenceId) return;
      await speakViaSynthesis(trimmed);
    }
  })();
}

export function speakAnnouncement(text: string): SpeakAnnouncementResult {
  if (typeof window === "undefined") return "skipped";
  const trimmed = text.trim();
  if (!trimmed) return "skipped";

  if (!isAnnouncementAudioUnlocked()) {
    if (!pendingTexts.includes(trimmed)) pendingTexts.push(trimmed);
    return "queued_unlock";
  }

  void preloadPiperVoice().catch(() => {});
  runSequence(trimmed);
  return "played";
}

export function flushPendingAnnouncements(): void {
  if (!isAnnouncementAudioUnlocked() || pendingTexts.length === 0) return;
  const list = pendingTexts.splice(0, pendingTexts.length);
  for (const t of list) runSequence(t);
}

export function cancelAnnouncement(): void {
  activeSequenceId++;
  stopActive();
  stopChime();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}