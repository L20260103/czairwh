import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Sideways scroll stays on the table. overflow-y is clip so the column titles
 * still stick to the page, not to this box. Do not set overflow on the document:
 * overflow-x clip makes this browser clip vertical scrolling too.
 */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      data-sticky-scroll="unclipped"
      className="relative w-full min-w-0 touch-pan-y overflow-x-auto overflow-y-clip"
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
        "app-sticky-head h-10 px-3 text-left align-middle text-[11px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap text-[#86868b] shadow-[0_1px_0_rgba(0,0,0,0.08)] [&:has([role=checkbox])]:pr-0",
        className,
      )}
      style={style}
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
