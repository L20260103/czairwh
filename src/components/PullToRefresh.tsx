import { useEffect, useRef, type ReactNode } from "react";

const MAX_OFFSET = 120;
const THRESHOLD = 70;
const HOLD = 56;
const RESISTANCE = 0.5;
const PARALLAX = 0.6;

function easeOut(t: number) {
  return 1 - (1 - t) ** 3;
}

function tween(from: number, to: number, ms: number, onFrame: (value: number) => void) {
  return new Promise<void>((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      onFrame(from + (to - from) * easeOut(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

/** PlayStation-style pull: the list moves as one block, and the arrow spins only while refreshing. */
export function PullToRefresh({
  enabled,
  onRefresh,
  children,
}: {
  enabled: boolean;
  onRefresh: () => Promise<void>;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const armRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<SVGSVGElement>(null);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;
    const content = contentRef.current;
    const disc = discRef.current;
    const arm = armRef.current;
    const arrow = arrowRef.current;
    if (!content || !disc || !arm || !arrow) return;

    let offset = 0;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let decided = false;
    let pulling = false;
    let armed = false;
    let busy = false;
    let frame = 0;

    const scrollTopAt = (target: EventTarget | null) => {
      let el = target instanceof Element ? target : null;
      while (el && el !== document.documentElement) {
        const style = getComputedStyle(el);
        const scrollable = style.overflowY === "auto" || style.overflowY === "scroll" || style.overflowY === "overlay";
        if (scrollable && el.scrollHeight > el.clientHeight + 2) return el.scrollTop;
        el = el.parentElement;
      }
      return window.scrollY || document.scrollingElement?.scrollTop || 0;
    };

    const paint = (next: number, spinning: boolean) => {
      offset = next;
      content.style.transform = next > 0 ? `translate3d(0, ${next}px, 0)` : "";
      content.dataset.ptrOffset = String(Math.round(next));
      if (next <= 0 && !spinning) {
        disc.style.opacity = "0";
        disc.style.transform = "translate3d(-50%, 0, 0) scale(0)";
        arrow.style.animation = "";
        return;
      }
      disc.style.opacity = "1";
      disc.style.transform = `translate3d(-50%, ${next * PARALLAX}px, 0) scale(1)`;
      if (!spinning) {
        arrow.style.animation = "";
        arm.style.transform = `rotate(${(next / MAX_OFFSET) * 320}deg)`;
      }
    };

    const onStart = (event: TouchEvent) => {
      if (busy || window.innerWidth >= 1024) return;
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      decided = false;
      pulling = false;
    };
    const onMove = (event: TouchEvent) => {
      if (!tracking || busy) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dy = touch.clientY - startY;
      const dx = touch.clientX - startX;
      // A scroll-up gesture on Android often starts with a few downward pixels.
      // preventDefault on that first move cancels the rest of the gesture, so
      // the page and every nested scroller stay stuck. Decide only after a
      // clear pull, and never cancel an upward or sideways move.
      if (!decided) {
        if (Math.abs(dy) < 28 && Math.abs(dx) < 28) return;
        decided = true;
        const atTop = scrollTopAt(event.target) <= 0;
        if (!(atTop && dy > 28 && dy > Math.abs(dx) * 1.5)) {
          tracking = false;
          pulling = false;
          return;
        }
        pulling = true;
      }
      if (!pulling || dy <= 0) return;
      // Never cancel the gesture. preventDefault on touchmove makes Android
      // WebView drop the rest of the scroll, on every page.
      const next = Math.min(MAX_OFFSET, Math.max(0, dy) * RESISTANCE);
      if (!armed && next >= THRESHOLD) {
        armed = true;
        navigator.vibrate?.(12);
      }
      if (next < THRESHOLD) armed = false;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint(next, false);
      });
    };
    const finish = async (from: number) => {
      arrow.style.animation = "";
      await Promise.all([
        tween(from, 0, 280, (value) => paint(value, false)),
        tween(1, 0, 280, (value) => {
          disc.style.opacity = String(value);
          disc.style.transform = `translate3d(-50%, ${offset * PARALLAX}px, 0) scale(${value})`;
        }),
      ]);
      paint(0, false);
      busy = false;
      content.dataset.ptrState = "idle";
    };
    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      if (!pulling || busy) return;
      pulling = false;
      const released = offset;
      if (released < THRESHOLD) {
        void tween(released, 0, 220, (value) => paint(value, false));
        return;
      }
      busy = true;
      content.dataset.ptrState = "hold";
      void tween(released, HOLD, 180, (value) => paint(value, false)).then(async () => {
        paint(HOLD, false);
        arrow.style.animation = "ptr-spin 0.8s linear infinite";
        const started = performance.now();
        try {
          await refreshRef.current();
        } finally {
          const wait = 400 - (performance.now() - started);
          if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
          await finish(HOLD);
        }
      });
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [enabled]);

  return (
    <>
      <div
        ref={discRef}
        aria-hidden
        className="ptr-disc lg:hidden"
        style={{ top: "calc(3.5rem + env(safe-area-inset-top) + 6px)" }}
      >
        <div ref={armRef}>
          <svg ref={arrowRef} viewBox="0 0 24 24" className="ptr-arrow" fill="none">
            <path d="M19 12a7 7 0 1 1-2.1-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M16.2 3.2v4.4h-4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div ref={contentRef} className="app-scroll-content" data-ptr-offset="0" data-ptr-state="idle">
        {children}
      </div>
    </>
  );
}
