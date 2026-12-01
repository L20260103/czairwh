import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Windowed list for the phone and the opened fold.
 * Only the rows near the screen are in the document, so a few thousand items stay smooth.
 */
export function VirtualList<T>({
  items,
  estimate,
  getKey,
  render,
  className,
}: {
  items: T[];
  estimate: number;
  getKey: (item: T) => string;
  render: (item: T) => ReactNode;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({ top: 0, height: 800, columns: 1 });
  const animated = useRef(false);

  useEffect(() => {
    let frame = 0;
    function measure() {
      const width = host.current?.clientWidth ?? window.innerWidth;
      const columns = width >= 520 && window.innerWidth < 1024 ? 2 : 1;
      const rect = host.current?.getBoundingClientRect();
      const top = rect ? Math.max(0, -rect.top) : 0;
      const height = window.innerHeight;
      setMetrics((current) => {
        if (current.columns === columns && current.height === height && Math.abs(current.top - top) < estimate / 2) return current;
        return { top, height, columns };
      });
    }
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [estimate, items.length]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      animated.current = true;
    }, 400);
    return () => window.clearTimeout(id);
  }, []);

  const columns = metrics.columns;
  const rowCount = Math.ceil(items.length / columns);
  const start = Math.max(0, Math.floor(metrics.top / estimate) - 2);
  const visible = Math.ceil(metrics.height / estimate) + 5;
  const end = Math.min(rowCount, start + visible);

  return (
    <div ref={host} className={className} style={{ height: rowCount * estimate, position: "relative" }}>
      <div style={{ position: "absolute", top: start * estimate, left: 0, right: 0 }} className="grid gap-3" data-columns={columns}>
        {Array.from({ length: end - start }, (_, offset) => {
          const row = start + offset;
          const slice = items.slice(row * columns, row * columns + columns);
          return (
            <div
              key={slice.map(getKey).join("-")}
              className={cn(columns === 2 ? "grid grid-cols-2 gap-3" : "grid", !animated.current && start === 0 && offset < 8 && "app-card")}
              style={!animated.current && start === 0 && offset < 8 ? { animationDelay: `${offset * 24}ms` } : undefined}
            >
              {slice.map((item) => (
                <div key={getKey(item)}>{render(item)}</div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
