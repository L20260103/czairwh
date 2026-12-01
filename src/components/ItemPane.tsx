import type { ReactNode } from "react";

import { useLockBodyScroll } from "@/lib/lockBodyScroll";

/** Pushed item screen. Phone covers the list. An opened fold keeps the list beside it, without scrolling that list. */
export function ItemPane({ children }: { children: ReactNode }) {
  useLockBodyScroll(true);
  return (
    <div className="item-pane fixed z-20 flex flex-col overflow-hidden overscroll-contain bg-[#f4f7f9] px-4 pt-4 inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-0 md:left-auto md:w-[min(32rem,48vw)] md:border-l md:border-[#e6eef4] md:bg-white md:px-5 md:pt-5 md:shadow-[-16px_0_40px_-28px_rgba(18,96,158,0.45)]">
      {children}
    </div>
  );
}
