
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
import { CheckCircle2, UserCheck } from "lucide-react";
import type { Sale } from "@/lib/types";
import { updateSalePickupNumber } from "@/services/sales-service";
import { getStorePrinterSettings } from "@/services/printer-settings-service";
import { isBluetoothPrintFailure, printKitchenCopy, printCashierReceipt } from "@/lib/printers/print-sale";
import { useBluetoothPrinterSession } from "@/context/bluetooth-printer-session-context";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { upsertKitchenQueueFromSale } from "@/services/kitchen-queue-service";
import { parsePickupInput } from "@/lib/pickup-number-input";
import {
  CustomerOrderNumberDisplay,
  CustomerOrderNumberKeypad,
} from "@/components/customer-order-number-keypad";

interface PaymentSuccessDialogProps {
  isOpen: boolean;
  onClose: () => void;
  details: {
    total: number;
    amountPaid: number;
    change: number;
    paymentMethod: "Cash" | "GCash" | "On Credit";
    pickupNumber: number;
    saleId: string;
    sale: Sale;
  };
  /** Pre-fill suggested tag from a resumed Pay later hold. */
  suggestedPickupOverride?: number | null;
}

export function PaymentSuccessDialog({
  isOpen,
  onClose,
  details,
  suggestedPickupOverride,
}: PaymentSuccessDialogProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const btSession = useBluetoothPrinterSession();
  const [pickupInput, setPickupInput] = useState("");
  const [saving, setSaving] = useState(false);

  const suggestedPickup = suggestedPickupOverride ?? details.pickupNumber;

  useEffect(() => {
    if (isOpen) {
      const prefill =
        suggestedPickupOverride != null && suggestedPickupOverride >= 1
          ? String(suggestedPickupOverride)
          : "";
      setPickupInput(prefill);
      void upsertKitchenQueueFromSale(details.sale, user?.fullName ?? null).catch((e) =>
        console.warn("Kitchen queue upsert failed:", e),
      );
    }
  }, [isOpen, details.sale, details.saleId, user?.fullName, suggestedPickupOverride]);

  if (!isOpen) return null;

  const isCreditSale = details.paymentMethod === "On Credit";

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
      await updateSalePickupNumber(details.saleId, pickup);
      const saleToPrint: Sale = { ...details.sale, pickupNumber: pickup };
      const printerSettings = await getStorePrinterSettings(details.sale.storeId);
      const useSession = btSession?.storeId === details.sale.storeId;
      const kitchenOpts = { cashierName: user?.fullName ?? null };
      try {
        if (useSession) await btSession.printKitchen(saleToPrint, printerSettings, kitchenOpts);
        else await printKitchenCopy(saleToPrint, printerSettings, kitchenOpts);
      } catch (e) {
        if (!isBluetoothPrintFailure(e)) {
          toast({
            variant: "destructive",
            title: "Kitchen print failed",
            description: e instanceof Error ? e.message : "Check printer settings.",
          });
        }
      }
      try {
        if (useSession) await btSession.printReceipt(saleToPrint, printerSettings);
        else await printCashierReceipt(saleToPrint, printerSettings);
      } catch (e) {
        if (!isBluetoothPrintFailure(e)) {
          toast({
            variant: "destructive",
            title: "Receipt print failed",
            description: e instanceof Error ? e.message : "Check printer settings.",
          });
        }
      }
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
            {isCreditSale ? (
              <UserCheck className="h-12 w-12 text-primary" />
            ) : (
              <CheckCircle2 className="h-12 w-12 text-green-500" />
            )}
            <DialogTitle className="text-xl text-center font-bold">
              {isCreditSale ? "Sale on account" : "Payment successful"}
            </DialogTitle>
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
            <span className="text-muted-foreground">Total</span>
            <span className="font-semibold tabular-nums">₱{details.total.toFixed(2)}</span>
          </div>
          {!isCreditSale ? (
            <>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid</span>
                <span className="font-semibold tabular-nums">₱{details.amountPaid.toFixed(2)}</span>
              </div>
              <Separator />
              <div className="flex justify-between text-base">
                <span className="text-muted-foreground">Change</span>
                <span className="font-bold tabular-nums text-primary">₱{details.change.toFixed(2)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paid</span>
              <span className="font-semibold tabular-nums">₱{details.amountPaid.toFixed(2)}</span>
            </div>
          )}
        </div>

        <DialogFooter className="sm:justify-stretch">
          <Button onClick={() => void finish()} disabled={saving} className="w-full py-6 text-lg">
            {saving ? "Printing…" : "Next Customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}