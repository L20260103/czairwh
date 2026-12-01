import { PackagePlus } from "lucide-react";

import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

/** Manual needs-restock flag. A second click clears an open flag and leaves completed history. */
export function NeedsRestockMark({ materialId, className }: { materialId: string; className?: string }) {
  const { state, setNeedsRestock } = useInventory();
  const material = state.materials.find((item) => item.id === materialId);
  const flagged = material?.needsRestock === true;
  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-md md:size-9",
        flagged ? "bg-[#fdecea] text-[#d9342b]" : "text-[#7d92a3] hover:bg-[#f3f7fa] hover:text-[#12609e]",
        className,
      )}
      aria-pressed={flagged}
      aria-label={flagged ? "Clear needs restock" : "Needs restock"}
      title={flagged ? "Clear needs restock" : "Needs restock"}
      data-testid="needs-restock"
      data-flagged={flagged ? "true" : "false"}
      disabled={!material}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void setNeedsRestock(materialId, !flagged);
      }}
    >
      <PackagePlus className="size-4" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
