import { useState, type ComponentType } from "react";
import { Boxes, ScrollText, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/common";
import { MovementForm } from "@/components/MovementForm";
import { MovementList } from "@/components/MovementList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { materialName, movementTypeLabel } from "@/lib/format";
import { formatQty, getReorderSuggestions, movementsNewestFirst, stockedMaterialIds } from "@/lib/inventory/inventory";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { MovementType } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

const panelClass = "min-w-0 rounded-2xl bg-white p-4 ring-1 ring-[#e7eef4] shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)]";

const MOVE_TYPES: MovementType[] = ["receipt", "issue", "return"];

/** 总览（#/）。 */
export function DashboardPage() {
  const { state } = useInventory();
  const [moveType, setMoveType] = useState<MovementType | null>(null);
  const reorder = getReorderSuggestions(state);
  const recent = movementsNewestFirst(state).slice(0, 6);
  const stockedIds = stockedMaterialIds(state);
  const stockedCount = state.materials.reduce((count, material) => count + (stockedIds.has(material.id) ? 1 : 0), 0);
  const lowest = reorder.slice(0, 3);
  const stats: { href: string; label: string; value: string; note: string; icon: ComponentType<{ className?: string; strokeWidth?: number }>; tone: "sky" | "red" }[] = [
    { href: "/inventory", label: "Stocked materials", value: String(stockedCount), note: "Has a movement. Zero still counts.", icon: Boxes, tone: "sky" },
    { href: "/reorder", label: "Below minimum", value: String(reorder.length), note: "Stocked installation consumables only. This does not order.", icon: TriangleAlert, tone: "red" },
    { href: "/history", label: "Movements", value: String(state.movements.length), note: "Quantities stay fixed. Text can be edited in History.", icon: ScrollText, tone: "sky" },
  ];

  return (
    <div>
      <PageHeader title="Dashboard">
        Coolzone Heating & Cooling warehouse ledger. On-hand counts include only materials that have had a receipt, issue, or return. Products that have never been stocked are not treated as short. Below-minimum counts only Installation Consumables and their subcategories. Every device shares this ledger. New entries use the current time.
      </PageHeader>

      <div className="grid items-start gap-3 grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const alert = stat.tone === "red";
          return (
            <Link
              key={stat.href}
              href={stat.href}
              className={cn(
                "rounded-2xl bg-white p-4 ring-1 shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)] transition",
                alert ? "ring-[#f3c7c4] hover:ring-[#d9342b]" : "ring-[#e7eef4] hover:ring-[#b7d7ea]",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-[#5c6d7a]">{stat.label}</p>
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-xl",
                    alert ? "bg-[#fdecea] text-[#d9342b]" : "bg-[#e7f4fb] text-[#12609e]",
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
              </div>
              <p className={cn("mt-3 truncate text-2xl font-semibold tabular-nums", alert ? "text-[#d9342b]" : "text-[#2b2b2b]")}>
                {stat.value}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{stat.note}</p>
            </Link>
          );
        })}

        <section className="rounded-2xl bg-white p-4 ring-1 ring-[#f3c7c4] shadow-[0_10px_28px_-22px_rgba(217,52,43,0.45)]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-[#5c6d7a]">Low stock</p>
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#fdecea] text-[#d9342b]">
              <TriangleAlert className="size-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-[#d9342b]">{reorder.length}</p>
          {lowest.length === 0 ? (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">No stocked consumables are below their minimum.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {lowest.map((item) => (
                <li key={item.material.id} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-medium text-[#2b2b2b]">{materialName(item.material)}</span>
                  <span className="shrink-0 text-xs tabular-nums text-[#d9342b]">
                    {formatQty(item.onHand)} / {formatQty(item.material.minStock)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/reorder" className="mt-2 inline-block text-xs font-medium text-[#12609e]">
            View all
          </Link>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {MOVE_TYPES.map((type) => (
              <Button
                key={type}
                type="button"
                variant="outline"
                className="h-8 bg-white px-1 text-xs"
                onClick={() => setMoveType(type)}
              >
                {movementTypeLabel(type)}
              </Button>
            ))}
          </div>
        </section>
      </div>

      <section className={cn(panelClass, "mt-5")}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold text-[#2b2b2b]">Recent movements</h2>
          <Link href="/history" className="text-sm font-medium text-[#12609e]">
            All history
          </Link>
        </div>
        <MovementList rows={recent} materials={state.materials} suppliers={state.suppliers} summary />
      </section>

      {moveType ? (
        <Dialog open onOpenChange={(open) => !open && setMoveType(null)}>
          <DialogContent className="sm:max-w-5xl" style={{ maxWidth: "64rem" }}>
            <DialogHeader>
              <DialogTitle>{movementTypeLabel(moveType)}</DialogTitle>
              <DialogDescription>Record a {movementTypeLabel(moveType).toLowerCase()} on the shared ledger.</DialogDescription>
            </DialogHeader>
            <MovementForm
              key={moveType}
              initialType={moveType}
              initialMaterialId=""
              unknownMaterial={false}
              onMaterialChange={() => {}}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
