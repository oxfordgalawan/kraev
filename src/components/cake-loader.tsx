"use client";

import React from 'react';
import { cn } from '@/lib/utils';

export function CakeLoader({ className }: { className?: string }) {
  return (
    <div
      className={cn("cake-loader", className)}
      role="status"
      aria-live="polite"
      aria-label="Loading"
    >
      <span className="cake-loader__cherry" aria-hidden />
      <span className="cake-loader__tier cake-loader__tier--sm" aria-hidden />
      <span className="cake-loader__tier cake-loader__tier--md" aria-hidden />
      <span className="cake-loader__tier cake-loader__tier--lg" aria-hidden />
    </div>
  );
}

/** Viewport-centered splash (auth bootstrap, etc.). */
export function FullPageLoader({ message = "Loading…" }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background">
      <CakeLoader />
      <p className="text-lg font-semibold tracking-wider text-muted-foreground">{message}</p>
    </div>
  );
}

/** Centered loader inside app shell (main / sidebar layout). */
export function PageLoader({ message }: { message?: string }) {
  return (
    <div className="flex min-h-[min(70dvh,100%)] flex-1 flex-col items-center justify-center gap-4 py-16">
      <CakeLoader />
      {message ? (
        <p className="text-lg font-semibold tracking-wider text-muted-foreground">{message}</p>
      ) : null}
    </div>
  );
}
