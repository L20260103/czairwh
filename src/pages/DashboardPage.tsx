import { PageHeader } from "@/components/common";
import { MovementList } from "@/components/MovementList";
import { buttonVariants } from "@/components/ui/button";
import { BilingualName } from "@/components/BilingualName";
import { displayStoredText, formatAud, joinMeta, locationText } from "@/lib/format";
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

/** 总览（#/）。 */
export function DashboardPage() {
  const { state } = useInventory();
  const reorder = getReorderSuggestions(state);
  const recent = movementsNewestFirst(state).slice(0, 6);
  const stockedIds = stockedMaterialIds(state);
  const stockedCount = state.materials.reduce((count, material) => count + (stockedIds.has(material.id) ? 1 : 0), 0);
  const stats = [
    { href: "/inventory", label: "Stocked materials", value: String(stockedCount), note: "Has a movement. Zero still counts." },
    { href: "/reorder", label: "Below minimum", value: String(reorder.length), note: "Stocked installation consumables only. This does not order." },
    { href: "/history", label: "Movements", value: String(state.movements.length), note: "Quantities stay fixed. Text can be edited in History." },
    { href: "/move", label: "Remembered operator", value: state.lastOperator ? displayStoredText(state.lastOperator) : "Not set", note: "Not a sign-in account." },
  ];

  return (
    <div>
      <PageHeader title="Dashboard">
        Coolzone Heating & Cooling warehouse ledger. On-hand counts include only materials that have had a receipt, issue, or return. Catalogue items that have never been stocked are not treated as short. Below-minimum counts only Installation Consumables and their subcategories. Every device shares this ledger. New entries use the current time.
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.href}
            href={stat.href}
            className="rounded-xl bg-white p-4 ring-1 ring-foreground/10 transition hover:ring-[#1f5f78]"
          >
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums text-[#1c3144]">{stat.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/move?type=receipt" className={cn(buttonVariants({ variant: "default" }), "h-10 px-4")}>
          Record a receipt
        </Link>
        <Link href="/move?type=issue" className={cn(buttonVariants({ variant: "outline" }), "h-10 bg-white px-4")}>
          Record an issue
        </Link>
        <Link href="/move?type=return" className={cn(buttonVariants({ variant: "outline" }), "h-10 bg-white px-4")}>
          Record a return
        </Link>
      </div>

      <div className="mt-5 grid min-w-0 gap-4 xl:grid-cols-5">
        <section className="min-w-0 rounded-xl bg-white p-4 ring-1 ring-foreground/10 xl:col-span-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-[#1c3144]">Recent history</h2>
            <Link href="/history" className="text-sm text-[#1f5f78]">
              All history
            </Link>
          </div>
          <MovementList rows={recent} materials={state.materials} suppliers={state.suppliers} compact />
        </section>

        <section className="min-w-0 rounded-xl bg-white p-4 ring-1 ring-foreground/10 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-[#1c3144]">Reorder</h2>
            <Link href="/reorder" className="text-sm text-[#1f5f78]">
              View suggestions
            </Link>
          </div>
          {reorder.length === 0 ? (
            <p className="text-sm text-muted-foreground">No stocked consumables are below their minimum.</p>
          ) : (
            <ul className="grid gap-3">
              {reorder.slice(0, 5).map((item) => (
                <li key={item.material.id} className="border-b border-[#e6eef3] pb-3 last:border-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <BilingualName nameZh={item.material.nameZh} nameEn={item.material.nameEn} className="font-medium" />
                      <p className="text-xs text-muted-foreground">
                        {joinMeta([item.material.sku, displayStoredText(locationText(item.material.location))])}
                      </p>
                    </div>
                  </div>
                  <p className="mt-1 text-sm tabular-nums">
                    On hand {formatQty(item.onHand)} / Min {formatQty(item.material.minStock)}{" "}
                    {getUnit(item.material.unit).label}
                    <span className="ml-2 text-[#8a4b16]">Suggest {formatQty(item.suggested)}</span>
                  </p>
                  <CheapestLine state={state} materialId={item.material.id} />
                  <Link
                    href={`/move?type=receipt&material=${item.material.id}`}
                    className="mt-1 inline-block text-sm text-[#1f5f78]"
                  >
                    Record a receipt
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-[#ead9c4] bg-[#fbf6ee] p-4 text-sm leading-6 text-[#6b4423]">
        <p className="font-medium">These figures are shared.</p>
        <p>Stored in Supabase. Another computer that opens this address sees the same stock and history. There is no sign-in, so anyone with the address can edit. Nothing is written to Tradify or monday.</p>
      </section>
    </div>
  );
}
