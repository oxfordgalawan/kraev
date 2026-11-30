"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { CHROME_WEB_BLUETOOTH_FLAG_URL } from "@/lib/printers/chrome-bluetooth-flag";
import { Copy, ExternalLink } from "lucide-react";

export function ChromeBluetoothFlagLink({ className }: { className?: string }) {
  const { toast } = useToast();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(CHROME_WEB_BLUETOOTH_FLAG_URL);
      toast({
        title: "Link copied",
        description: "Paste it into Chrome’s address bar and press Enter.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Could not copy",
        description: "Select and copy the link manually.",
      });
    }
  };

  return (
    <div
      className={
        className ??
        "flex flex-col gap-2 rounded-md border border-border/80 bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <p className="text-xs text-muted-foreground sm:max-w-[45%]">
        If reconnect fails, enable this flag in Chrome, restart the browser, then Reconnect.
      </p>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <a
          href={CHROME_WEB_BLUETOOTH_FLAG_URL}
          className="min-w-0 break-all rounded border border-dashed border-border bg-background px-2 py-1.5 font-mono text-[11px] leading-snug text-foreground underline-offset-2 hover:underline"
          title="Open in Chrome"
        >
          {CHROME_WEB_BLUETOOTH_FLAG_URL}
        </a>
        <div className="flex shrink-0 gap-2">
          <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => void copyLink()}>
            <Copy className="h-3.5 w-3.5" aria-hidden />
            Copy link
          </Button>
          <Button type="button" size="sm" variant="secondary" className="gap-1.5" asChild>
            <a href={CHROME_WEB_BLUETOOTH_FLAG_URL}>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              Open
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}