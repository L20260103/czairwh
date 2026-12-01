import { useState, type ComponentType } from "react";
import { Boxes, PackageMinus, PackagePlus, ScrollText, Undo2 } from "lucide-react";

import { PageHeader } from "@/components/common";
import { MovementForm } from "@/components/MovementForm";
import { MovementList } from "@/components/MovementList";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { movementTypeLabel } from "@/lib/format";
import { movementsNewestFirst, stockedMaterialIds } from "@/lib/inventory/inventory";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { MovementType } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

const panelClass = "min-w-0 rounded-2xl bg-white p-4 ring-1 ring-[#e7eef4] shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)]";
const kpiClass = "flex h-full min-w-0 flex-col rounded-2xl bg-white p-4 shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)] ring-1";

const QUICK_ACTIONS: { type: MovementType; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { type: "receipt", label: "Receipt", icon: PackagePlus },
  { type: "issue", label: "Issue", icon: PackageMinus },
  { type: "return", label: "Return", icon: Undo2 },
];

/** 总览（#/）。 */
export function DashboardPage() {
  const { state } = useInventory();
  const [moveType, setMoveType] = useState<MovementType | null>(null);
  const recent = movementsNewestFirst(state).slice(0, 6);
  const stockedIds = stockedMaterialIds(state);
  const stockedCount = state.materials.reduce((count, material) => count + (stockedIds.has(material.id) ? 1 : 0), 0);
  const stats: { href: string; label: string; value: string; note: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
    { href: "/inventory", label: "Stocked materials", value: String(stockedCount), note: "Has a movement. Zero still counts.", icon: Boxes },
    { href: "/history", label: "Movements", value: String(state.movements.length), note: "Quantities stay fixed. Text can be edited in History.", icon: ScrollText },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" descriptionClassName="max-lg:hidden">
        Coolzone Heating & Cooling warehouse ledger. On-hand counts include only materials that have had a receipt, issue, or return. Products that have never been stocked are not treated as short. Every device shares this ledger. New entries use the current time.
      </PageHeader>

      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.href}
              href={stat.href}
              className={cn(kpiClass, "min-h-36 ring-[#e7eef4] transition hover:ring-[#b7d7ea]")}
            >
              <div className="flex min-h-8 items-start justify-between gap-3">
                <p className="text-xs font-medium text-[#5c6d7a]">{stat.label}</p>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#e7f4fb] text-[#12609e]">
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
              </div>
              <p className="mt-3 truncate text-2xl font-semibold tabular-nums text-[#2b2b2b]">{stat.value}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{stat.note}</p>
            </Link>
          );
        })}

        <section className={cn(kpiClass, "ring-[#e7eef4]")}>
          <p className="flex min-h-8 items-center text-xs font-medium text-[#5c6d7a]">Quick actions</p>
          <div className="mt-3 grid min-h-[4.5rem] flex-1 grid-cols-3 gap-2 sm:min-h-20">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.type}
                  type="button"
                  className="flex h-full min-h-[4.5rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#f3f8fc] px-2 text-sm font-semibold text-[#2b2b2b] ring-1 ring-[#d5e6f2] transition hover:bg-[#e7f4fb] hover:ring-[#2a93d0] active:translate-y-px active:bg-[#dcedf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12609e] sm:min-h-20"
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      window.location.hash = `#/move?type=${action.type}`;
                      return;
                    }
                    setMoveType(action.type);
                  }}
                >
                  <Icon className="size-5 text-[#12609e]" strokeWidth={1.75} />
                  {action.label}
                </button>
              );
            })}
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
