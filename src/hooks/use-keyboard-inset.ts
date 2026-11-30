"use client";

import * as React from "react";
import { useIsMobile } from "@/hooks/use-mobile";

function measureInset(): { bottomInset: number; viewportHeight: number } {
  const vv = window.visualViewport;
  if (!vv) {
    return { bottomInset: 0, viewportHeight: window.innerHeight };
  }
  const bottomInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  return { bottomInset, viewportHeight: vv.height };
}

/** Bottom occlusion from the on-screen keyboard (mobile / tablet only). */
export function useKeyboardInset(): { bottomInset: number; viewportHeight: number } {
  const isMobile = useIsMobile();
  const [state, setState] = React.useState({ bottomInset: 0, viewportHeight: 0 });

  React.useEffect(() => {
    if (!isMobile || typeof window === "undefined" || !window.visualViewport) {
      setState({ bottomInset: 0, viewportHeight: 0 });
      return;
    }

    const update = () => setState(measureInset());
    update();

    const vv = window.visualViewport;
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [isMobile]);

  return state;
}