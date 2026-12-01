import { useState, type ComponentType } from "react";
import { ArrowLeftRight, Boxes, ScrollText, TriangleAlert, UserRound } from "lucide-react";

import { PageHeader } from "@/components/common";
import { MovementForm } from "@/components/MovementForm";
import { MovementList } from "@/components/MovementList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { displayStoredText, formatAud, joinMeta, locationText, materialName } from "@/lib/format";
import { cheapestOffers, supplierName } from "@/lib/inventory/catalog";
import { formatQty, getReorderSuggestions, movementsNewestFirst, stockedMaterialIds } from "@/lib/inventory/inventory";
import { getUnit } from "@/lib/inventory/units";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import type { InventoryState } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

function CheapestLine({ state, materialId }: { state: InventoryState; materialId: string }) {
  const best = cheapestOffers(state.supplierProducts, materialId)[0];
  if (!best) return <p className="mt-1 text-xs text-muted-foreground">No supplier price yet.</p>;
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      Lowest {supplierName(state.suppliers, best.supplierId)}
      {best.supplierCode ? ` · ${best.supplierCode}` : ""} · {formatAud(best.priceExGst)} ex GST
    </p>
  );
}

const panelClass = "min-w-0 rounded-2xl bg-white p-4 ring-1 ring-[#e7eef4] shadow-[0_10px_28px_-22px_rgba(18,96,158,0.7)]";

/** 总览（#/）。 */
export function DashboardPage() {
  const { state } = useInventory();
  const [moveOpen, setMoveOpen] = useState(false);
  const reorder = getReorderSuggestions(state);
  const recent = movementsNewestFirst(state).slice(0, 6);
  const stockedIds = stockedMaterialIds(state);
  const stockedCount = state.materials.reduce((count, material) => count + (stockedIds.has(material.id) ? 1 : 0), 0);
  const stats: { href: string; label: string; value: string; note: string; icon: ComponentType<{ className?: string; strokeWidth?: number }>; tone: "sky" | "red" }[] = [
    { href: "/inventory", label: "Stocked materials", value: String(stockedCount), note: "Has a movement. Zero still counts.", icon: Boxes, tone: "sky" },
    { href: "/reorder", label: "Below minimum", value: String(reorder.length), note: "Stocked installation consumables only. This does not order.", icon: TriangleAlert, tone: "red" },
    { href: "/history", label: "Movements", value: String(state.movements.length), note: "Quantities stay fixed. Text can be edited in History.", icon: ScrollText, tone: "sky" },
    { href: "/move", label: "Remembered operator", value: state.lastOperator ? displayStoredText(state.lastOperator) : "Not set", note: "Not a sign-in account.", icon: UserRound, tone: "sky" },
  ];

  return (
    <div>
      <PageHeader title="Dashboard">
        Coolzone Heating & Cooling warehouse ledger. On-hand counts include only materials that have had a receipt, issue, or return. Products that have never been stocked are not treated as short. Below-minimum counts only Installation Consumables and their subcategories. Every device shares this ledger. New entries use the current time.
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
      </div>

      <div className="mt-5 grid min-w-0 gap-4 xl:grid-cols-5">
        <section className={cn(panelClass, "xl:col-span-3")}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-[#2b2b2b]">Recent movements</h2>
            <Link href="/history" className="text-sm font-medium text-[#12609e]">
              All history
            </Link>
          </div>
          <MovementList rows={recent} materials={state.materials} suppliers={state.suppliers} compact />
        </section>

        <div className="min-w-0 xl:col-span-2">
          <section className={panelClass}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-[#2b2b2b]">Low stock</h2>
              <Link href="/reorder" className="text-sm font-medium text-[#12609e]">
                View suggestions
              </Link>
            </div>
            {reorder.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stocked consumables are below their minimum.</p>
            ) : (
              <ul>
                {reorder.slice(0, 5).map((item) => (
                  <li key={item.material.id} className="flex gap-3 border-b border-[#eef3f7] py-3 last:border-0">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#d9342b]" aria-hidden />
                    <div className="min-w-0">
                      <span className="font-medium text-[#2b2b2b]">{materialName(item.material)}</span>
                      <p className="text-xs text-muted-foreground">
                        {joinMeta([item.material.sku, displayStoredText(locationText(item.material.location))])}
                      </p>
                      <p className="mt-1 text-sm tabular-nums">
                        On hand {formatQty(item.onHand)} / Min {formatQty(item.material.minStock)}{" "}
                        {getUnit(item.material.unit).label}
                        <span className="ml-2 text-[#d9342b]">Suggest {formatQty(item.suggested)}</span>
                      </p>
                      <CheapestLine state={state} materialId={item.material.id} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Button type="button" className="mt-3 h-11 w-full" onClick={() => setMoveOpen(true)}>
            Receipt / Issue / Return
          </Button>
        </div>
      </div>

      {moveOpen ? (
        <Dialog open onOpenChange={(open) => !open && setMoveOpen(false)}>
          <DialogContent className="sm:max-w-5xl" style={{ maxWidth: "64rem" }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ArrowLeftRight className="size-4 text-[#12609e]" />
                Receipt / Issue / Return
              </DialogTitle>
              <DialogDescription>Record a receipt, issue, or return on the shared ledger.</DialogDescription>
            </DialogHeader>
            <MovementForm
              initialType="receipt"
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
