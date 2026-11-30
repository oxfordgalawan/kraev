"use client";

import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CallPickupButton({
  disabled,
  busy,
  onClick,
  size = "sm",
  className,
  label = "Call",
}: {
  disabled?: boolean;
  busy?: boolean;
  onClick: () => void;
  size?: "sm" | "default";
  className?: string;
  label?: string;
}) {
  return (
    <Button
      type="button"
      size={size}
      variant="outline"
      className={cn("gap-1", className)}
      disabled={disabled || busy}
      onClick={onClick}
    >
      <Megaphone className="h-3.5 w-3.5" />
      {busy ? "Calling…" : label}
    </Button>
  );
}