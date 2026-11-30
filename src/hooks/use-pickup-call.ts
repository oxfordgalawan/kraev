"use client";

import { useCallback, useEffect, useState } from "react";
import { buildPickupCallText, pickupLabelFromNumbers } from "@/lib/voice/pickupAnnounce";
import { speakAnnouncement, flushPendingAnnouncements } from "@/lib/voice/announceClient";
import {
  isAnnouncementAudioUnlocked,
  unlockAnnouncementAudio,
  preloadPiperVoice,
} from "@/lib/voice/piperTts";
import { initVoiceVolume } from "@/lib/voice/voiceVolume";
import { useToast } from "@/hooks/use-toast";

export function usePickupCall() {
  const [unlocked, setUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [callingId, setCallingId] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    initVoiceVolume();
    setUnlocked(isAnnouncementAudioUnlocked());
    if (isAnnouncementAudioUnlocked()) {
      void preloadPiperVoice().catch(() => {});
    }
  }, []);

  const refreshUnlocked = useCallback(() => {
    setUnlocked(isAnnouncementAudioUnlocked());
  }, []);

  const enableSound = useCallback(async () => {
    setUnlocking(true);
    try {
      const ok = await unlockAnnouncementAudio();
      setUnlocked(ok);
      if (ok) {
        flushPendingAnnouncements();
        void preloadPiperVoice().catch(() => {});
        toast({ title: "Sound enabled", description: "You can call pickup numbers aloud." });
      } else {
        toast({
          variant: "destructive",
          title: "Could not enable sound",
          description: "Run npm run download:piper-voices if Piper models are missing.",
        });
      }
    } finally {
      setUnlocking(false);
    }
  }, [toast]);

  const callPickup = useCallback(
    async (
      id: string,
      pickupNumber: number | null | undefined,
      fallbackDisplay: string | null | undefined,
      serviceType?: "dine-in" | "takeout" | null,
    ) => {
      const label = pickupLabelFromNumbers(pickupNumber, fallbackDisplay);
      if (!label) {
        toast({
          variant: "destructive",
          title: "No pickup number",
          description: "This order has no number to call.",
        });
        return;
      }

      if (!isAnnouncementAudioUnlocked()) {
        toast({
          title: "Enable sound first",
          description: "Tap Enable sound at the top of the page.",
        });
        return;
      }

      setCallingId(id);
      try {
        const text = buildPickupCallText(label, serviceType);
        const result = speakAnnouncement(text);
        if (result === "queued_unlock") {
          toast({ title: "Enable sound first" });
        }
      } finally {
        window.setTimeout(() => setCallingId(null), 800);
      }
    },
    [toast],
  );

  return { unlocked, unlocking, callingId, enableSound, callPickup, refreshUnlocked };
}