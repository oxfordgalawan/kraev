"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Clock } from "lucide-react";
import type { OpenOrder } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { updateOpenOrderPickupNumber } from "@/services/open-order-service";
import { upsertKitchenQueueFromOpenOrder } from "@/services/kitchen-queue-service";
import { printKitchenForOpenOrder } from "@/lib/open-order-print";
import { parsePickupInput } from "@/lib/pickup-number-input";
import {
  CustomerOrderNumberDisplay,
  CustomerOrderNumberKeypad,
} from "@/components/customer-order-number-keypad";
import { OPEN_ORDERS_REFRESH_EVENT } from "@/services/open-order-service";

export function HoldOrderPickupDialog({
  isOpen,
  onClose,
  openOrder,
  suggestedPickup,
}: {
  isOpen: boolean;
  onClose: () => void;
  openOrder: OpenOrder;
  suggestedPickup: number;
}) {
  const { toast } = useToast();
  const [pickupInput, setPickupInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPickupInput(
        openOrder.pickupNumber != null && openOrder.pickupNumber >= 1
          ? String(openOrder.pickupNumber)
          : "",
      );
    }
  }, [isOpen, openOrder.id, openOrder.pickupNumber]);

  if (!isOpen) return null;

  const useSuggested = () => {
    if (saving) return;
    setPickupInput(String(suggestedPickup));
  };

  const finish = async () => {
    const pickup = parsePickupInput(pickupInput);
    if (pickup == null) {
      toast({
        variant: "destructive",
        title: "Invalid number",
        description: "Enter a number from 1 to 999.",
      });
      return;
    }

    setSaving(true);
    try {
      await updateOpenOrderPickupNumber(openOrder.id, pickup);
      const withPickup: OpenOrder = { ...openOrder, pickupNumber: pickup };
      await upsertKitchenQueueFromOpenOrder(withPickup);
      try {
        await printKitchenForOpenOrder(withPickup);
      } catch (e) {
        console.warn("Kitchen print for held order failed:", e);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(OPEN_ORDERS_REFRESH_EVENT));
      }
      toast({
        title: "Order held",
        description: `Unpaid — customer tag #${pickup}. Collect payment from Unpaid when ready.`,
      });
      onClose();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not save number",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !saving && void finish()}>
      <DialogContent className="gap-3 sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader className="space-y-2 pb-0">
          <div className="flex flex-col items-center gap-2">
            <Clock className="h-12 w-12 text-amber-600" />
            <DialogTitle className="text-xl text-center font-bold">Order held</DialogTitle>
          </div>
        </DialogHeader>

        <CustomerOrderNumberDisplay
          pickupInput={pickupInput}
          suggestedPickup={suggestedPickup}
          saving={saving}
          onUseSuggested={useSuggested}
        />

        <CustomerOrderNumberKeypad
          pickupInput={pickupInput}
          setPickupInput={setPickupInput}
          saving={saving}
        />

        <div className="space-y-2 rounded-lg bg-secondary/50 p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total due</span>
            <span className="font-semibold tabular-nums">₱{openOrder.total.toFixed(2)}</span>
          </div>
          <Separator />
          <p className="text-xs text-muted-foreground">
            Kitchen ticket prints after you confirm the tag. Payment is collected later from Unpaid.
          </p>
        </div>

        <DialogFooter className="sm:justify-stretch">
          <Button onClick={() => void finish()} disabled={saving} className="w-full py-6 text-lg">
            {saving ? "Saving…" : "Next Customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}