import { personColor, personInitials, supplierColor, supplierInitials } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/** The Orders Sent supplier tile. Receipts use the same shape and colours. */
export function InitialsAvatar({
  name,
  initials,
  size = "md",
  testId,
}: {
  name: string;
  initials?: string;
  size?: "md" | "lg";
  testId?: string;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-2xl font-semibold text-white",
        size === "lg" ? "size-12 text-base" : "size-11 text-sm",
      )}
      style={{ background: supplierColor(name) }}
      data-testid={testId}
      aria-hidden
    >
      {initials ?? supplierInitials(name)}
    </span>
  );
}

/** Small mark for who placed the order, sitting on the corner of the supplier tile. */
export function OrdererBadge({ name }: { name: string }) {
  const label = `Ordered by ${name.trim()}`;
  return (
    <span
      className="person-badge absolute -right-1 -bottom-1 grid size-[22px] place-items-center rounded-full text-[10px] leading-none font-bold text-white"
      style={{ background: personColor(name) }}
      title={label}
      aria-label={label}
      data-testid="receipt-orderer"
    >
      {personInitials(name)}
    </span>
  );
}
