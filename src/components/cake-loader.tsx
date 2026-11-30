"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { KraevBrandLoader } from "@/components/kraev-brand-loader";

/** App-wide loader (KRAEV stroke animation, adapted from Uiverse). */
export function CakeLoader({ className }: { className?: string }) {
  return (
    <KraevBrandLoader scale={0.38} className={cn("justify-center", className)} />
  );
}

/** Viewport-centered splash (auth bootstrap, etc.). */
export function FullPageLoader({ message = "Loading…" }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background">
      <KraevBrandLoader scale={0.65} />
      <p className="text-lg font-semibold tracking-wider text-muted-foreground">{message}</p>
    </div>
  );
}

/** Centered loader inside app shell (main / sidebar layout). */
export function PageLoader({ message }: { message?: string }) {
  return (
    <div className="flex min-h-[min(70dvh,100%)] flex-1 flex-col items-center justify-center gap-4 py-16">
      <KraevBrandLoader scale={0.55} />
      {message ? (
        <p className="text-lg font-semibold tracking-wider text-muted-foreground">{message}</p>
      ) : null}
    </div>
  );
}