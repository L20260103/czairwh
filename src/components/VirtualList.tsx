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

  useEffect(() => {
    function measure() {
      const columns = window.innerWidth >= 768 && window.innerWidth < 1024 ? 2 : 1;
      const rect = host.current?.getBoundingClientRect();
      const top = rect ? Math.max(0, -rect.top) : 0;
      setMetrics({ top, height: window.innerHeight, columns });
    }
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [items.length]);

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
              className={cn(columns === 2 ? "grid grid-cols-2 gap-3" : "grid", start === 0 && "app-card")}
              style={start === 0 ? { animationDelay: `${Math.min(offset, 8) * 24}ms` } : undefined}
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
