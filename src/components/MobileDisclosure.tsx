import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { useAppLayout } from "@/lib/layout";
import { cn } from "@/lib/utils";

/** Settings-style disclosure. On the desktop the contents stay in place. */
export function MobileDisclosure({
  title,
  children,
  forceOpen = false,
  testId,
  desktopClassName,
}: {
  title: string;
  children: ReactNode;
  forceOpen?: boolean;
  testId?: string;
  /** Wrapper used only at 1024px and wider, so the desktop layout stays put. */
  desktopClassName?: string;
}) {
  const layout = useAppLayout();
  const [open, setOpen] = useState(false);
  if (layout === "desktop") return <div className={desktopClassName}>{children}</div>;
  const shown = open || forceOpen;
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]" data-testid={testId}>
      <button
        type="button"
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left"
        aria-expanded={shown}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="text-[17px] font-medium text-[#1c3144]">{title}</span>
        <ChevronRight className={cn("size-5 shrink-0 text-[#8aa0b0] transition-transform", shown && "rotate-90")} />
      </button>
      {shown ? <div className="border-t border-[#eef3f7] px-4 py-3">{children}</div> : null}
    </div>
  );
}
