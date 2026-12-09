import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A wide table needs overflow-x: auto. Pairing that with anything but clip also
 * makes the wrapper a vertical scroll container. Sticky `top` is then measured
 * inside the table, so the header+toolbar offset pushes the header down over the
 * first rows. Clip avoids that on browsers with single-axis scroll containers.
 * Where clip is rewritten to hidden, skip the overflow so the header sticks to the page.
 */
function horizontalScrollDoesNotTrapSticky(): boolean {
  if (typeof document === "undefined") return false;
  const scroller = document.createElement("div");
  scroller.style.cssText =
    "overflow-x:auto;overflow-y:clip;position:absolute;top:400px;left:0;width:8px;height:120px;visibility:hidden;pointer-events:none";
  const sticky = document.createElement("div");
  sticky.style.cssText = "position:sticky;top:80px;height:8px";
  const filler = document.createElement("div");
  filler.style.height = "300px";
  scroller.append(sticky, filler);
  document.documentElement.appendChild(scroller);
  const scrollerBox = scroller.getBoundingClientRect();
  const stickyBox = sticky.getBoundingClientRect();
  scroller.remove();
  if (scrollerBox.height < 50) return false;
  return stickyBox.top - scrollerBox.top < 40;
}

const allowHorizontalScroll = horizontalScrollDoesNotTrapSticky();

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      data-sticky-scroll={allowHorizontalScroll ? "page" : "unclipped"}
      className={cn(
        "relative w-full min-w-0",
        allowHorizontalScroll ? "touch-[pan-x_pan-y] overflow-x-auto overflow-y-clip" : "touch-pan-y overflow-visible",
      )}
    >
      <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b", className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-[#e8f1f6] transition-colors hover:bg-[#f7fbfe] has-aria-expanded:bg-[#f7fbfe] data-[state=selected]:bg-[#f4f9fc]",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, style, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "sticky z-10 h-10 bg-white px-3 text-left align-middle text-[11px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap text-[#86868b] shadow-[0_1px_0_rgba(0,0,0,0.08)] [&:has([role=checkbox])]:pr-0",
        className,
      )}
      style={{
        top: "calc(var(--app-frame-inset, 0px) + var(--app-header-offset, 0px) + var(--sticky-toolbar-height, 0px) - 2px)",
        ...style,
      }}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("px-3 py-3.5 align-middle break-words whitespace-normal [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
