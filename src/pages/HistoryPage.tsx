import { useMemo, useState } from "react";

import { PageHeader } from "@/components/common";
import { ScanSearchField } from "@/components/ScanSearchField";
import { StickySearch } from "@/components/StickyToolbar";
import { MovementList } from "@/components/MovementList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { materialName } from "@/lib/format";
import { categoryPath, supplierCodesByMaterial, supplierNamesByMaterial, supplierName } from "@/lib/inventory/catalog";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { specSearchText } from "@/lib/inventory/specs";
import { movementsNewestFirst } from "@/lib/inventory/inventory";
import type { MovementType } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

type TypeFilter = "all" | MovementType;

const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "receipt", label: "Receipt" },
  { id: "issue", label: "Issue" },
  { id: "return", label: "Return" },
];

/** 流水（#/history?q=&job=&material=&type=）。 */
export function HistoryPage() {
  const params = useSearchParams();
  const { state } = useInventory();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [job, setJob] = useState(params.get("job") ?? "");
  const [materialId, setMaterialId] = useState(params.get("material") ?? "");
  const initialType = params.get("type");
  const [type, setType] = useState<TypeFilter>(
    initialType === "receipt" || initialType === "issue" || initialType === "return" ? initialType : "all",
  );

  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const supplierNames = useMemo(
    () => supplierNamesByMaterial(state.supplierProducts, state.suppliers),
    [state.supplierProducts, state.suppliers],
  );
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const jobQuery = job.trim().toLowerCase();
    const materialById = new Map(state.materials.map((m) => [m.id, m]));
    return movementsNewestFirst(state).filter((row) => {
      if (
        (type !== "all" && row.type !== type) ||
        (materialId && row.materialId !== materialId) ||
        (jobQuery && !row.jobNumber.toLowerCase().includes(jobQuery))
      )
        return false;
      if (!q) return true;
      const material = materialById.get(row.materialId);
      return textHasAllWords(
        [
          material?.sku,
          material?.czCode,
          material?.nameEn,
          material?.nameZh,
          material ? categoryPath(state.categories, material.categoryId) : "",
          material ? specSearchText(material.specs) : "",
          material ? supplierCodes.get(material.id) ?? "" : "",
          material ? supplierNames.get(material.id) ?? "" : "",
          row.locationCode,
          row.supplierId ? supplierName(state.suppliers, row.supplierId) : "",
          row.operator,
          row.jobNumber,
          row.recipient,
          row.reference,
          row.notes,
        ].join(" "),
        query,
      );
    });
  }, [job, materialId, query, state, supplierCodes, supplierNames, type]);

  const selectedMaterial = state.materials.find((m) => m.id === materialId);

  return (
    <div>
      <PageHeader title="History" />
      <StickySearch
        filtersActive={!!job.trim() || type !== "all" || !!materialId}
        search={
          <ScanSearchField
            value={query}
            onChange={(value) => {
              setMaterialId("");
              setQuery(value);
            }}
            materials={state.materials}
            offers={state.supplierProducts}
            onScan={(material) => {
              setMaterialId(material.id);
              setQuery(material.sku);
            }}
            ariaLabel="Scan or search history"
          />
        }
        filters={() => (
          <div className="grid gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={job}
                onChange={(event) => setJob(event.target.value)}
                placeholder="Filter by job number"
                className="h-11 bg-white sm:max-w-xs"
                aria-label="Filter by job number"
              />
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Movement type">
                {TYPE_FILTERS.map((filter) => (
                  <Button
                    key={filter.id}
                    type="button"
                    variant={type === filter.id ? "default" : "outline"}
                    className={cn("h-11", type !== filter.id && "bg-white")}
                    aria-checked={type === filter.id}
                    role="radio"
                    onClick={() => setType(filter.id)}
                  >
                    {filter.label}
                  </Button>
                ))}
              </div>
            </div>
            {selectedMaterial ? (
              <p className="text-sm break-words text-muted-foreground">
                Showing only {materialName(selectedMaterial)} ({selectedMaterial.sku}).
                <button type="button" className="ml-2 text-[#0071e3]" onClick={() => setMaterialId("")}>
                  Show all materials
                </button>
              </p>
            ) : null}
          </div>
        )}
      />
      <p className="mb-3 hidden text-xs text-muted-foreground lg:block">Showing {rows.length}</p>
      <div className="min-w-0 rounded-2xl bg-white p-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] sm:p-4">
        <MovementList rows={rows} materials={state.materials} suppliers={state.suppliers} editable />
      </div>
    </div>
  );
}
