import { bilingualLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/** English catalogue name. Uses the English name when it exists, otherwise the Chinese name. */
export function BilingualName({
  nameZh,
  nameEn,
  className,
}: {
  nameZh: string;
  nameEn: string;
  className?: string;
}) {
  return <span className={cn("break-words", className)}>{bilingualLabel(nameZh, nameEn)}</span>;
}
