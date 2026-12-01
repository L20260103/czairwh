import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useLockBodyScroll } from "@/lib/lockBodyScroll";

/** Pushed item screen. Portaled to the body so a transformed list cannot show through it. */
export function ItemPane({ children }: { children: ReactNode }) {
  useLockBodyScroll(true);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div className="item-pane fixed inset-x-0 bottom-0 z-[35] flex flex-col overflow-hidden overscroll-contain bg-[#f6f6f8] px-4 pt-4 top-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(120px+env(safe-area-inset-bottom))] md:bottom-0 md:left-auto md:w-[min(32rem,48vw)] md:bg-white md:px-5 md:pt-5 md:pb-5">
      {children}
    </div>,
    document.body,
  );
}
