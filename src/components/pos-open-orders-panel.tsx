"use client";

import { useEffect, useState } from "react";
import {
  deleteOpenOrder,
  updateOpenOrderAssignment,
} from "@/services/open-order-service";
import { deleteKitchenQueueByOpenOrderId } from "@/services/kitchen-queue-service";
import type { OpenOrder } from "@/lib/types";
import { printKitchenForOpenOrder } from "@/lib/open-order-print";
import { isBluetoothPrintFailure } from "@/lib/printers/print-sale";
import { POS_FEATURE_TABLES } from "@/lib/pos-features";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { UtensilsCrossed, ShoppingBag, Printer } from "lucide-react";
import { tableChipDisplayText } from "@/lib/table-display";
import { openOrderServiceLabel } from "@/lib/order-service-label";
import { customerOrderTag } from "@/lib/customer-order-label";
import { displayOrderNumber } from "@/lib/order-number";
import { AssignTableDialog } from "@/components/assign-table-dialog";
import { OpenOrderItemsDialog } from "@/components/open-order-items-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useResumeOpenOrder } from "@/context/resume-open-order-context";

export function PosOpenOrdersPanel({
  openOrders,
  showStoreNames = false,
  storeNameById,
}: {
  openOrders: OpenOrder[];
  showStoreNames?: boolean;
  storeNameById?: Map<string, string>;
}) {
  const [cancelTarget, setCancelTarget] = useState<OpenOrder | null>(null);
  const [assignTarget, setAssignTarget] = useState<OpenOrder | null>(null);
  const [detailOrder, setDetailOrder] = useState<OpenOrder | null>(null);
  const { requestResume } = useResumeOpenOrder();
  const { toast } = useToast();
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);

  const handleKitchenPrint = async (o: OpenOrder) => {
    setPrintingOrderId(o.id);
    try {
      await printKitchenForOpenOrder(o);
      toast({ title: "Kitchen ticket sent", description: "Sent to the kitchen printer." });
    } catch (e) {
      if (!isBluetoothPrintFailure(e)) {
        toast({
          variant: "destructive",
          title: "Kitchen print failed",
          description: e instanceof Error ? e.message : "Check printer settings.",
        });
      }
    } finally {
      setPrintingOrderId(null);
    }
  };

  const handleCancelHeld = async () => {
    if (!cancelTarget) return;
    try {
      await deleteOpenOrder(cancelTarget.id);
      await deleteKitchenQueueByOpenOrderId(cancelTarget.id);
      toast({ title: "Order removed" });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not remove",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setCancelTarget(null);
    }
  };

  const ServiceBadge = ({ o }: { o: OpenOrder }) => {
    const label = openOrderServiceLabel(o);
    if (label === "dine-in") {
      return (
        <Badge className="w-fit border-border bg-muted font-normal text-foreground">
          <UtensilsCrossed className="mr-1 h-3 w-3" />
          Dine-in
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="w-fit font-normal">
        <ShoppingBag className="mr-1 h-3 w-3" />
        Takeout
      </Badge>
    );
  };

  return (
    <>
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Unpaid</CardTitle>
        </CardHeader>
        <CardContent>
          {openOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No unpaid orders.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead className="w-[100px]">Type</TableHead>
                    <TableHead className="w-[280px] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {openOrders.map((o) => (
                    <TableRow
                      key={o.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setDetailOrder(o)}
                    >
                      <TableCell className="align-top">
                        <div className="text-left">
                          <span
                            className="text-xl font-bold tabular-nums text-primary"
                            title={
                              o.orderNumber != null
                                ? `Ref ${displayOrderNumber(o.orderNumber, o.id)}`
                                : undefined
                            }
                          >
                            {customerOrderTag(o.pickupNumber, o.orderNumber, o.id)}
                          </span>
                          <span className="mt-0.5 block font-semibold tabular-nums text-foreground">
                            ₱{o.total.toFixed(2)}
                          </span>
                          {o.note ? (
                            <span className="mt-1 block max-w-[200px] truncate text-xs text-muted-foreground">
                              {o.note}
                            </span>
                          ) : null}
                          {o.tableLabel ? (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {tableChipDisplayText(o.tableLabel)}
                            </span>
                          ) : null}
                          {showStoreNames && storeNameById?.get(o.storeId) ? (
                            <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
                              {storeNameById.get(o.storeId)}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <ServiceBadge o={o} />
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          {POS_FEATURE_TABLES ? (
                            <Button type="button" size="sm" variant="outline" onClick={() => setAssignTarget(o)}>
                              Table
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            disabled={printingOrderId === o.id}
                            onClick={() => void handleKitchenPrint(o)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </Button>
                          <Button type="button" size="sm" variant="destructive" onClick={() => setCancelTarget(o)}>
                            Cancel
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <OpenOrderItemsDialog
        order={detailOrder}
        isOpen={!!detailOrder}
        onClose={() => setDetailOrder(null)}
        onLoadToPos={(o) => {
          setDetailOrder(null);
          requestResume(o);
        }}
      />

      <AssignTableDialog
        open={!!assignTarget}
        onOpenChange={(open) => !open && setAssignTarget(null)}
        storeId={assignTarget?.storeId ?? ""}
        onAssigned={async (choice) => {
          if (!assignTarget) return;
          try {
            await updateOpenOrderAssignment(assignTarget.id, {
              tableId: choice.table?.id ?? null,
              tableLabel: choice.table?.label ?? null,
              serviceType: choice.serviceType,
            });
            toast({ title: "Table updated" });
          } catch (e) {
            toast({
              variant: "destructive",
              title: "Could not update",
              description: e instanceof Error ? e.message : "Try again.",
            });
          } finally {
            setAssignTarget(null);
          }
        }}
      />

      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this order?</AlertDialogTitle>
            <AlertDialogDescription>It will not appear in sales or inventory.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancelHeld}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
