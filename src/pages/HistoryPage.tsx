import { useMemo, useState } from "react";

import { PageHeader } from "@/components/common";
import { StickySearch } from "@/components/StickyToolbar";
import { MovementList } from "@/components/MovementList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bilingualLabel, locationText } from "@/lib/format";
import { categoryPath, supplierName } from "@/lib/inventory/catalog";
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
      return [
        material?.sku,
        material?.nameZh,
        material?.nameEn,
        material ? locationText(material.location) : "",
        material ? categoryPath(state.categories, material.categoryId) : "",
        row.supplierId ? supplierName(state.suppliers, row.supplierId) : "",
        row.operator,
        row.jobNumber,
        row.recipient,
        row.reference,
        row.notes,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [job, materialId, query, state, type]);

  const selectedMaterial = state.materials.find((m) => m.id === materialId);

  return (
    <div>
      <PageHeader title="History">
        Shown in Melbourne time. Before and after quantities are replayed in movement order, so they match on-hand stock. If a receipt has a supplier, it appears in the reference column. Operator, job, recipient, reference, and notes can be edited. Quantity, material, type, and time cannot.
      </PageHeader>
      <StickySearch
        search={
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search SKU, name, job, or notes"
            className="h-11 w-full bg-white"
            aria-label="Search history"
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
                Showing only {bilingualLabel(selectedMaterial.nameZh, selectedMaterial.nameEn)} ({selectedMaterial.sku}).
                <button type="button" className="ml-2 text-[#1f5f78]" onClick={() => setMaterialId("")}>
                  Show all materials
                </button>
              </p>
            ) : null}
          </div>
        )}
      />
      <p className="mb-3 text-xs text-muted-foreground">Showing {rows.length}</p>
      <div className="min-w-0 rounded-xl bg-white p-3 ring-1 ring-foreground/10 sm:p-4">
        <MovementList rows={rows} materials={state.materials} suppliers={state.suppliers} editable />
      </div>
    </div>
  );
}
