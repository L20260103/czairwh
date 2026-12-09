import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

/** Star or unstar a material by its CZ code. The screen updates before the save finishes. */
export function CommonStar({ czCode, className }: { czCode: string; className?: string }) {
  const { state, setCommonItem } = useInventory();
  const code = czCode.trim();
  const starred = code.length > 0 && state.commonItems.includes(code);
  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-xl leading-none md:size-9",
        starred ? "text-[#c4844a]" : "text-[#7d92a3] hover:bg-[#f3f7fa] hover:text-[#0071e3]",
        className,
      )}
      aria-pressed={starred}
      aria-label={starred ? "Remove from Common" : "Add to Common"}
      title={code ? (starred ? "Remove from Common" : "Add to Common") : "This item has no CZ code"}
      data-testid="common-star"
      data-starred={starred ? "true" : "false"}
      disabled={!code}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setCommonItem(code, !starred);
      }}
    >
      <span aria-hidden>{starred ? "★" : "☆"}</span>
    </button>
  );
}
