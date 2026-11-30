import * as React from "react"

/** Phones + ~10" tablets (e.g. 1280×800) use bottom nav; fixed sidebar from 1400px up. */
const MOBILE_BREAKPOINT = 1400

export const COMPACT_NAV_MAX_WIDTH_PX = MOBILE_BREAKPOINT - 1

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener("change", onChange)
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return !!isMobile
}
