import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Item screen over the list. The pane itself scrolls. It is not a fixed-height
 * box with a nested scroller: Android WebView drops touch scrolling in that setup.
 */
export function ItemPane({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div
      data-scroll-root=""
      className="item-pane fixed inset-0 z-[35] overflow-x-clip overflow-y-auto overscroll-y-contain bg-[#f6f6f8] px-4 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(7.5rem+env(safe-area-inset-bottom))] touch-pan-y md:right-0 md:left-auto md:w-[min(32rem,48vw)] md:bg-white md:px-5 md:pt-5"
    >
      {children}
    </div>,
    document.body,
  );
}
