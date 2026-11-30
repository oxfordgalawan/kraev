"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";
import { useIsMobile } from "@/hooks/use-mobile";

export function LoginShell({ children }: { children: React.ReactNode }) {
  const isMobile = useIsMobile();
  const { bottomInset, viewportHeight } = useKeyboardInset();

  const handleFocusCapture = (event: React.FocusEvent) => {
    if (!isMobile) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") return;

    requestAnimationFrame(() => {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const outerStyle: React.CSSProperties | undefined =
    isMobile && viewportHeight > 0
      ? {
          minHeight: viewportHeight,
          paddingBottom: bottomInset > 0 ? bottomInset : undefined,
        }
      : undefined;

  return (
    <div
      className={cn(
        "overflow-y-auto overscroll-contain bg-background",
        !isMobile && "min-h-screen",
        isMobile && "min-h-[100dvh]",
      )}
      style={outerStyle}
      onFocusCapture={handleFocusCapture}
    >
      <div
        className="flex min-h-full flex-col items-center justify-center px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="w-full max-w-sm space-y-6">{children}</div>
      </div>
    </div>
  );
}