"use client";

import {
  DEFAULT_PIPER_VOICE_CHOICE,
  type PiperVoiceChoice,
  piperModelPublicPaths,
  resolvePiperModelId,
} from "@/lib/voice/piperVoices";
import { createVoiceAudio } from "@/lib/voice/voiceVolume";
import { playChimeLead } from "@/lib/voice/chime";

const UNLOCK_KEY = "kraev-voice-unlocked";
export const TTS_UNLOCK_PHRASE = "Pickup announcements are enabled.";

const LOCAL_VOICE_BASE = "/piper/models/";

type PiperEngine = {
  generate: (text: string, voice: string, speaker?: number) => Promise<{ file: Blob }>;
};

let enginePromise: Promise<PiperEngine> | null = null;
let preloadPromise: Promise<void> | null = null;
let loadedModel: string | null = null;

export function isAnnouncementAudioUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(UNLOCK_KEY) === "1";
}

export function setAnnouncementAudioUnlocked(unlocked: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(UNLOCK_KEY, unlocked ? "1" : "0");
}

async function loadPiperModule(): Promise<typeof import("piper-tts-web")> {
  // Served from /public/piper-tts-web.js (see scripts/copy-piper-assets.mjs)
  return import(/* webpackIgnore: true */ "/piper-tts-web.js") as Promise<typeof import("piper-tts-web")>;
}

async function verifyPiperAssets(): Promise<void> {
  const wasm = await fetch("/piper/piper_phonemize.wasm", { method: "HEAD" });
  if (!wasm.ok) {
    throw new Error(`Piper wasm missing (HTTP ${wasm.status}). Run npm install && postinstall.`);
  }
  const engine = await fetch("/piper-tts-web.js", { method: "HEAD" });
  if (!engine.ok) {
    throw new Error(`Piper engine missing (HTTP ${engine.status}).`);
  }
  const modelId = resolvePiperModelId(DEFAULT_PIPER_VOICE_CHOICE);
  const { onnx, config } = piperModelPublicPaths(modelId);
  const [onnxRes, cfgRes] = await Promise.all([
    fetch(onnx, { method: "HEAD" }),
    fetch(config, { method: "HEAD" }),
  ]);
  if (!onnxRes.ok || !cfgRes.ok) {
    throw new Error(`Voice model missing. Run: npm run download:piper-voices`);
  }
}

async function getEngine(): Promise<PiperEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      await verifyPiperAssets();
      const mod = await loadPiperModule();
      const voiceProvider = new mod.RemoteVoiceProvider({ baseUrl: LOCAL_VOICE_BASE });
      const onnxRuntime = new mod.OnnxWebRuntime({ basePath: "/onnx/", numThreads: 1 });
      return new mod.PiperWebEngine({ voiceProvider, onnxRuntime }) as PiperEngine;
    })().catch((e) => {
      enginePromise = null;
      throw e;
    });
  }
  return enginePromise;
}

export async function preloadPiperVoice(): Promise<void> {
  if (typeof window === "undefined") return;
  const modelId = resolvePiperModelId(DEFAULT_PIPER_VOICE_CHOICE);
  if (loadedModel === modelId && enginePromise) return;

  if (!preloadPromise) {
    preloadPromise = (async () => {
      const engine = await getEngine();
      await engine.generate("Ready.", modelId, 0);
      loadedModel = modelId;
    })().finally(() => {
      preloadPromise = null;
    });
  }
  await preloadPromise;
}

export async function synthesizePiperSpeech(text: string): Promise<Blob> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Empty text");
  const modelId = resolvePiperModelId(DEFAULT_PIPER_VOICE_CHOICE);
  const engine = await getEngine();
  const response = await engine.generate(trimmed, modelId, 0);
  loadedModel = modelId;
  return response.file;
}

export async function unlockAnnouncementAudio(): Promise<boolean> {
  try {
    const blobPromise = synthesizePiperSpeech(TTS_UNLOCK_PHRASE);
    blobPromise.catch(() => {});
    await playChimeLead();
    const blob = await blobPromise;
    const { audio, release } = await createVoiceAudio(blob);
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => { release(); resolve(); };
      audio.onerror = () => { release(); reject(new Error("Playback blocked")); };
      void audio.play().catch(reject);
    });
    setAnnouncementAudioUnlocked(true);
    return true;
  } catch {
    setAnnouncementAudioUnlocked(false);
    return false;
  }
}