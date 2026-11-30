"use client";

import { Delete } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function KeypadButton({
  children,
  onClick,
  disabled,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "default" | "muted";
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant={variant === "muted" ? "secondary" : "outline"}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-14 text-2xl font-semibold tabular-nums sm:h-16 sm:text-3xl",
        className,
      )}
    >
      {children}
    </Button>
  );
}

export function CustomerOrderNumberDisplay({
  pickupInput,
  suggestedPickup,
  saving,
  onUseSuggested,
}: {
  pickupInput: string;
  suggestedPickup: number;
  saving: boolean;
  onUseSuggested: () => void;
}) {
  const displayValue = pickupInput.trim() || "—";
  return (
    <div className="flex flex-col items-center gap-1">
      <p className="text-center text-sm font-medium text-muted-foreground">
        Order number — tag for the customer
      </p>
      <div
        className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-primary/25 bg-primary/5 px-4 py-3"
        aria-live="polite"
      >
        <span className="text-6xl font-extrabold leading-none text-primary sm:text-7xl">#</span>
        <span
          className={cn(
            "min-w-[3ch] text-center text-7xl font-extrabold leading-none tabular-nums sm:text-8xl",
            pickupInput.trim() ? "text-primary" : "text-muted-foreground/40",
          )}
        >
          {displayValue}
        </span>
      </div>
      <button
        type="button"
        className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
        disabled={saving}
        onClick={onUseSuggested}
      >
        Use suggested #{suggestedPickup}
      </button>
    </div>
  );
}

export function CustomerOrderNumberKeypad({
  pickupInput,
  setPickupInput,
  saving,
}: {
  pickupInput: string;
  setPickupInput: React.Dispatch<React.SetStateAction<string>>;
  saving: boolean;
}) {
  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  const appendDigit = (digit: string) => {
    if (saving) return;
    setPickupInput((prev) => {
      if (prev.length >= 3) return prev;
      if (!prev && digit === "0") return prev;
      const next = prev + digit;
      const n = parseInt(next, 10);
      if (!Number.isFinite(n) || n > 999) return prev;
      return next;
    });
  };

  const backspace = () => {
    if (saving) return;
    setPickupInput((prev) => prev.slice(0, -1));
  };

  return (
    <div className="grid grid-cols-3 gap-2">
      {digits.map((d) => (
        <KeypadButton key={d} disabled={saving} onClick={() => appendDigit(d)}>
          {d}
        </KeypadButton>
      ))}
      <KeypadButton disabled={saving} variant="muted" onClick={backspace}>
        <Delete className="h-7 w-7" />
      </KeypadButton>
      <KeypadButton disabled={saving} onClick={() => appendDigit("0")}>
        0
      </KeypadButton>
      <KeypadButton disabled={saving} variant="muted" onClick={() => setPickupInput("")}>
        Clear
      </KeypadButton>
    </div>
  );
}