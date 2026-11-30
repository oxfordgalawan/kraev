"use client";

import { PosSessionProvider } from "@/context/pos-session-context";
import { ResumeOpenOrderProvider } from "@/context/resume-open-order-context";
import { BluetoothPrinterSessionProvider } from "@/context/bluetooth-printer-session-context";
import { useAuth } from "@/context/auth-context";

function PosBluetoothPrinters({ children }: { children: React.ReactNode }) {
  const { currentStore } = useAuth();
  return (
    <BluetoothPrinterSessionProvider storeId={currentStore?.id}>
      {children}
    </BluetoothPrinterSessionProvider>
  );
}

export default function PosSectionLayout({ children }: { children: React.ReactNode }) {
  return (
    <PosSessionProvider>
      <ResumeOpenOrderProvider>
        <PosBluetoothPrinters>{children}</PosBluetoothPrinters>
      </ResumeOpenOrderProvider>
    </PosSessionProvider>
  );
}
