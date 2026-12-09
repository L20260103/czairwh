import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SwipeAction = {
  label: string;
  onClick: () => void;
  tone?: "primary" | "neutral";
};

const ACTION_WIDTH = 84;

/** Reminders-style swipe. A sideways drag reveals actions; a vertical drag still scrolls. */
export function SwipeRow({ actions, children, className }: { actions: SwipeAction[]; children: ReactNode; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  openRef.current = open;
  const width = actions.length * ACTION_WIDTH;

  useEffect(() => {
    const el = row.current;
    if (!el || actions.length === 0) return;
    const drag = { x: 0, y: 0, active: false, locked: false };
    const start = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch || touch.clientX < 28) return;
      drag.x = touch.clientX;
      drag.y = touch.clientY;
      drag.active = true;
      drag.locked = false;
    };
    const move = (event: TouchEvent) => {
      if (!drag.active) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (!drag.locked) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          drag.active = false;
          return;
        }
        drag.locked = true;
      }
      event.preventDefault();
      const base = openRef.current ? -width : 0;
      const next = Math.max(-width, Math.min(0, base + dx));
      el.style.transform = `translate3d(${next}px,0,0)`;
    };
    const end = (event: TouchEvent) => {
      if (!drag.locked) {
        drag.active = false;
        return;
      }
      const touch = event.changedTouches[0];
      const dx = touch ? touch.clientX - drag.x : 0;
      const base = openRef.current ? -width : 0;
      const willOpen = base + dx < -width / 2;
      el.style.transform = "";
      setOpen(willOpen);
      drag.active = false;
      drag.locked = false;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [actions.length, width]);

  return (
    <div className={cn("relative touch-pan-y overflow-hidden rounded-xl", className)}>
      <div className="absolute inset-y-0 right-0 flex">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            className={cn(
              "h-full text-sm font-semibold text-white",
              action.tone === "neutral" ? "bg-[#5c6d7a]" : "bg-[#0071e3]",
            )}
            style={{ width: ACTION_WIDTH }}
            onClick={() => {
              setOpen(false);
              action.onClick();
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <div
        ref={row}
        className="relative w-full min-w-0 max-w-full bg-white transition-transform duration-200"
        style={{ transform: open ? `translate3d(-${width}px,0,0)` : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
