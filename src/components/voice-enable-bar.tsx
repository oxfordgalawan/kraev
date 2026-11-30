"use client";

import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isAnnouncementAudioUnlocked } from "@/lib/voice/piperTts";
import { useEffect, useState } from "react";

export function VoiceEnableBar({
  onEnable,
  unlocking,
}: {
  onEnable: () => void | Promise<void>;
  unlocking?: boolean;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(!isAnnouncementAudioUnlocked());
  }, []);

  if (!show) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
      <p className="text-sm text-muted-foreground">
        Tap once to enable pickup number announcements on this device.
      </p>
      <Button
        type="button"
        size="sm"
        className="gap-1.5"
        disabled={unlocking}
        onClick={async () => {
          await onEnable();
          setShow(!isAnnouncementAudioUnlocked());
        }}
      >
        <Volume2 className="h-4 w-4" />
        {unlocking ? "Enabling…" : "Enable sound"}
      </Button>
    </div>
  );
}