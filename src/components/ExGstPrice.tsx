import { formatDollars, incGstAmount } from "@/lib/gst";
import { cn } from "@/lib/utils";

/** A stored ex-GST amount, with the 10% inc-GST figure underneath. */
export function ExGstPrice({ amount, className }: { amount: number; className?: string }) {
  if (!Number.isFinite(amount)) return <span className="text-[#8e8e93]">—</span>;
  return (
    <span className={cn("inline-flex min-w-0 max-w-full flex-col align-top", className)} data-testid="ex-gst-price">
      <span className="tabular-nums">{formatDollars(amount)} ex GST</span>
      <span className="text-[11px] font-normal leading-4 text-[#8e8e93]">{formatDollars(incGstAmount(amount))} inc GST</span>
    </span>
  );
}
