import { useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common";
import { ScanSearchField } from "@/components/ScanSearchField";
import { StickyToolbar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { downloadFile, reorderCsv } from "@/lib/csv";
import { ExGstPrice } from "@/components/ExGstPrice";
import { joinMeta, materialName } from "@/lib/format";
import { categoryPath, cheapestOffers, supplierCodesByMaterial, supplierNamesByMaterial, supplierName } from "@/lib/inventory/catalog";
import { formatQty, getReorderSuggestions } from "@/lib/inventory/inventory";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { specSearchText } from "@/lib/inventory/specs";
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
      {best.supplierCode ? ` · ${best.supplierCode}` : ""} · {best.supplierProductName}
      <ExGstPrice className="mt-0.5" amount={best.priceExGst} />
    </p>
  );
}

/** 待补货（#/reorder）。 */
export function ReorderPage() {
  const { state } = useInventory();
  const suggestions = getReorderSuggestions(state);
  const [query, setQuery] = useState("");
  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const supplierNames = useMemo(
    () => supplierNamesByMaterial(state.supplierProducts, state.suppliers),
    [state.supplierProducts, state.suppliers],
  );
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? suggestions.filter((item) =>
        textHasAllWords(
          [
            item.material.sku,
            item.material.czCode,
            item.material.nameEn,
            item.material.nameZh,
            supplierCodes.get(item.material.id) ?? "",
            supplierNames.get(item.material.id) ?? "",
            specSearchText(item.material.specs),
          ].join(" "),
          needle,
        ),
      )
    : suggestions;

  function exportCsv() {
    downloadFile("coolzone-reorder-suggestions.csv", `\uFEFF${reorderCsv(state)}`, "text/csv;charset=utf-8");
    toast.success("Downloaded coolzone-reorder-suggestions.csv");
  }

  return (
    <div>
      <PageHeader title="Reorder" />
      <StickyToolbar>
        <ScanSearchField
          value={query}
          onChange={setQuery}
          materials={state.materials}
          offers={state.supplierProducts}
          onScan={(material) => setQuery(material.sku)}
          ariaLabel="Scan or search reorder suggestions"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button className="h-11 px-4" onClick={exportCsv} disabled={suggestions.length === 0}>
            Export suggestions CSV
          </Button>
        </div>
      </StickyToolbar>
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#c9d5df] bg-white/70 px-4 py-10 text-center">
          <p className="font-medium text-[#1c3144]">
            {suggestions.length === 0 ? "No stocked consumables are below their minimum" : "No suggestions match"}
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {visible.map((item) => (
            <li key={item.material.id} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">
                      {materialName(item.material)}
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {joinMeta([
                      item.material.sku,
                      categoryPath(state.categories, item.material.categoryId),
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
                  className="text-sm font-medium text-[#0071e3]"
                >
                  Record receipt
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
