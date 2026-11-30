import { toast } from "sonner";

import { PageHeader } from "@/components/common";
import { StickyToolbar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { downloadFile, reorderCsv } from "@/lib/csv";
import { BilingualName } from "@/components/BilingualName";
import { displayStoredText, formatAud, joinMeta, locationText } from "@/lib/format";
import { categoryPath, cheapestOffers, supplierName } from "@/lib/inventory/catalog";
import { formatQty, getReorderSuggestions } from "@/lib/inventory/inventory";
import { getUnit } from "@/lib/inventory/units";
import { Link } from "@/lib/router";
import type { InventoryState } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

function ReorderPrice({ state, materialId }: { state: InventoryState; materialId: string }) {
  const best = cheapestOffers(state.supplierProducts, materialId)[0];
  if (!best) return <p className="mt-1 text-sm text-[#8a4b16]">No supplier price yet.</p>;
  return (
    <p className="mt-1 text-sm">
      Lowest {supplierName(state.suppliers, best.supplierId)}
      {best.supplierCode ? ` · ${best.supplierCode}` : ""} · {best.supplierProductName} · {formatAud(best.priceExGst)} ex GST
    </p>
  );
}

/** 待补货（#/reorder）。 */
export function ReorderPage() {
  const { state } = useInventory();
  const suggestions = getReorderSuggestions(state);

  function exportCsv() {
    downloadFile("coolzone-reorder-suggestions.csv", `\uFEFF${reorderCsv(state)}`, "text/csv;charset=utf-8");
    toast.success("Downloaded coolzone-reorder-suggestions.csv");
  }

  return (
    <div>
      <PageHeader title="Reorder">
        Only materials that have been stocked and whose category is Installation Consumables, or a category under it. Machines, ducting, outlets, and other categories do not appear here. Catalogue items with no movements are not treated as short. A row appears when on-hand stock is below the minimum. A stocked consumable at zero is still listed. Suggested quantity = minimum − on hand, filled only up to the minimum. There is no maximum stock and no order multiple. These figures are not sent to a supplier and are not written to Tradify or monday.
      </PageHeader>
      <StickyToolbar>
        <div className="flex flex-wrap items-center gap-3">
          <Button className="h-11 px-4" onClick={exportCsv} disabled={suggestions.length === 0}>
            Export suggestions CSV
          </Button>
          <p className="text-sm text-muted-foreground">This export downloads a file. It does not place an order.</p>
        </div>
      </StickyToolbar>
      {suggestions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#c9d5df] bg-white/70 px-4 py-10 text-center">
          <p className="font-medium text-[#1c3144]">No stocked consumables are below their minimum</p>
          <p className="mt-1 text-sm text-muted-foreground">
            A minimum of 0 is not watched. Catalogue items that have never been stocked are not short. Materials outside Installation Consumables do not appear here.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {suggestions.map((item) => (
            <li key={item.material.id} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">
                      <BilingualName nameZh={item.material.nameZh} nameEn={item.material.nameEn} />
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {joinMeta([
                      item.material.sku,
                      categoryPath(state.categories, item.material.categoryId),
                      displayStoredText(locationText(item.material.location)),
                    ])}
                  </p>
                  <ReorderPrice state={state} materialId={item.material.id} />
                </div>
                <p className="text-right">
                  <span className="block text-xs text-muted-foreground">Suggested</span>
                  <span className="text-2xl font-semibold tabular-nums text-[#8a4b16]">
                    {formatQty(item.suggested)}
                    <span className="ml-1 text-sm font-normal">{getUnit(item.material.unit).label}</span>
                  </span>
                </p>
              </div>
              <p className="mt-3 text-sm tabular-nums">
                On hand {formatQty(item.onHand)} · Min {formatQty(item.material.minStock)} {getUnit(item.material.unit).label}
              </p>
              <div className="mt-3">
                <Link
                  href={`/move?type=receipt&material=${item.material.id}`}
                  className="text-sm font-medium text-[#1f5f78]"
                >
                  Record a receipt when stock arrives
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
