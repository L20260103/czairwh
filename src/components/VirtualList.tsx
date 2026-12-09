import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const GAP = 0;

/**
 * Windowed list for the phone and the opened fold.
 * Row heights are measured, so the block below the list stays under the last card.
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
  const heights = useRef(new Map<string, number>());
  const updates = useRef(new Map<string, number>());
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const [version, setVersion] = useState(0);
  const [frame, setFrame] = useState({ top: 0, height: 800, columns: 1 });
  const animated = useRef(false);

  useEffect(() => {
    let raf = 0;
    function measure() {
      const width = host.current?.clientWidth ?? window.innerWidth;
      const columns = width >= 520 && window.innerWidth < 1024 ? 2 : 1;
      const rect = host.current?.getBoundingClientRect();
      const top = rect ? Math.max(0, -rect.top) : 0;
      const height = window.innerHeight;
      setFrame((current) => {
        if (current.columns === columns && current.height === height && Math.abs(current.top - top) < 24) return current;
        return { top, height, columns };
      });
    }
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        measure();
      });
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [items.length]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      animated.current = true;
    }, 400);
    return () => window.clearTimeout(id);
  }, []);

  const columns = frame.columns;
  const rowCount = Math.ceil(items.length / columns);
  const rowKeys: string[] = [];
  const rowHeights: number[] = [];
  for (let row = 0; row < rowCount; row += 1) {
    const slice = items.slice(row * columns, row * columns + columns);
    const key = slice.map(getKey).join("|");
    rowKeys.push(key);
    rowHeights.push(heights.current.get(key) ?? estimate);
  }
  const tops: number[] = [];
  let total = 0;
  for (let row = 0; row < rowCount; row += 1) {
    tops.push(total);
    total += rowHeights[row] + (row === rowCount - 1 ? 0 : GAP);
  }

  let start = 0;
  while (start < rowCount && tops[start] + rowHeights[start] < frame.top - estimate) start += 1;
  start = Math.max(0, start - 1);
  let end = start;
  const limit = frame.top + frame.height + estimate;
  while (end < rowCount && (tops[end] ?? 0) < limit) end += 1;
  end = Math.min(rowCount, end + 1);

  useLayoutEffect(() => {
    let changed = false;
    for (const [key, node] of nodes.current) {
      const height = node.offsetHeight;
      const seen = updates.current.get(key) ?? 0;
      if (height > 0 && seen < 3 && Math.abs((heights.current.get(key) ?? 0) - height) >= 2) {
        heights.current.set(key, height);
        updates.current.set(key, seen + 1);
        changed = true;
      }
    }
    if (changed) setVersion((current) => current + 1);
  });

  return (
    <div
      ref={host}
      className={cn("virtual-list app-inset-list", className)}
      style={{ height: Math.max(total, 0) }}
      data-rows={rowCount}
      data-measured={version}
    >
      {Array.from({ length: Math.max(0, end - start) }, (_, offset) => {
        const row = start + offset;
        const slice = items.slice(row * columns, row * columns + columns);
        const key = rowKeys[row] ?? String(row);
        return (
          <div
            key={key}
            ref={(node) => {
              if (node) nodes.current.set(key, node);
              else nodes.current.delete(key);
            }}
            className={cn(columns === 2 ? "grid gap-3" : "grid", !animated.current && row < 8 && "app-card")}
            style={{
              position: "absolute",
              top: tops[row] ?? 0,
              left: 0,
              right: 0,
              minWidth: 0,
              gridTemplateColumns: columns === 2 ? "minmax(0, 1fr) minmax(0, 1fr)" : undefined,
              animationDelay: !animated.current && row < 8 ? `${row * 24}ms` : undefined,
            }}
          >
            {slice.map((item) => (
              <div key={getKey(item)} className="min-w-0 max-w-full">
                {render(item)}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
