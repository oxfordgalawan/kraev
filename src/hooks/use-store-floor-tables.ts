"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { FloorPlanTable } from "@/lib/types";

export function useStoreFloorTables(storeId: string | undefined) {
  const [tables, setTables] = useState<FloorPlanTable[]>([]);

  useEffect(() => {
    if (!storeId) {
      setTables([]);
      return;
    }

    const supabase = getSupabase();

    const refresh = async () => {
      const { data } = await supabase.from("stores").select("floor_plan_tables").eq("id", storeId).maybeSingle();
      const raw = data?.floor_plan_tables;
      setTables(Array.isArray(raw) ? (raw as FloorPlanTable[]) : []);
    };

    void refresh();

    const channel = supabase
      .channel(`store_floor:${storeId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "stores", filter: `id=eq.${storeId}` },
        () => {
          void refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [storeId]);

  return tables;
}