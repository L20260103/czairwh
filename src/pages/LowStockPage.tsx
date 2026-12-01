import { useMemo, useState } from "react";
import { Check } from "lucide-react";

import { ItemPane } from "@/components/ItemPane";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { EmptyState, PageHeader } from "@/components/common";
import { NeedsRestockMark } from "@/components/NeedsRestockMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatSydneyDate, materialName } from "@/lib/format";
import { categoryPath } from "@/lib/inventory/catalog";
import type { Material, RestockLog } from "@/lib/inventory/types";
import { useAppLayout } from "@/lib/layout";
import { pushSearchParams, useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";

function matches(material: Material, categories: Parameters<typeof categoryPath>[0], needle: string): boolean {
  if (!needle) return true;
  const haystack = `${material.sku} ${material.czCode} ${material.nameEn} ${material.nameZh} ${categoryPath(categories, material.categoryId)}`.toLowerCase();
  return haystack.includes(needle);
}

/** Manual restock list (#/low-stock). */
export function LowStockPage() {
  const { state, markRestocked } = useInventory();
  const layout = useAppLayout();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const materialsById = useMemo(() => new Map(state.materials.map((material) => [material.id, material])), [state.materials]);
  const needs = state.materials
    .filter((material) => material.needsRestock && matches(material, state.categories, needle))
    .sort((a, b) => materialName(a).localeCompare(materialName(b), "en"));
  const history = state.restockLogs
    .filter((row) => row.restockedAt)
    .filter((row) => {
      const material = materialsById.get(row.materialId);
      return material ? matches(material, state.categories, needle) : needle.length === 0;
    })
    .sort((a, b) => (b.restockedAt ?? "").localeCompare(a.restockedAt ?? ""));

  async function tick(materialId: string) {
    setBusyId(materialId);
    await markRestocked(materialId);
    setBusyId(null);
  }

  return (
    <div>
      <PageHeader title="Low stock">
        Products marked Needs restock. Ticking Mark restocked takes a product off this list and keeps that date in the history below. Flagging it again from Products or its detail puts it back.
      </PageHeader>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search name, SKU, CZ code, or category"
        aria-label="Search low stock"
        className="mb-4 h-11"
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold text-[#2b2b2b]">Needs restock</h2>
        {needs.length === 0 ? (
          <EmptyState title={needle ? "No flagged products match" : "Nothing is flagged for restock"}>
            {needle ? "Try a different name or code." : "Use Needs restock on a product row or in its detail."}
          </EmptyState>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {needs.map((material) => (
              <li key={material.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-3 py-3 ring-1 ring-[#e7eef4]">
                <NeedsRestockMark materialId={material.id} />
                <button
                  type="button"
                  className="min-h-11 min-w-0 flex-1 text-left"
                  onClick={() => {
                    if (window.innerWidth >= 1024) return;
                    pushSearchParams((next) => next.set("item", material.id));
                  }}
                >
                  <p className="font-medium text-[#2b2b2b]">{materialName(material)}</p>
                  <p className="text-xs text-muted-foreground">
                    {[material.sku, material.czCode, categoryPath(state.categories, material.categoryId) || "Uncategorised"].filter(Boolean).join(" · ")}
                  </p>
                </button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 bg-white"
                  disabled={busyId === material.id}
                  onClick={() => void tick(material.id)}
                >
                  <Check className="size-4" aria-hidden />
                  Mark restocked
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-[#2b2b2b]">Restock history</h2>
        {history.length === 0 ? (
          <EmptyState title={needle ? "No restock history matches" : "No restock history yet"} />
        ) : (
          <ul className="grid gap-2">
            {history.map((row) => (
              <HistoryRow key={row.id} row={row} material={materialsById.get(row.materialId)} category={categoryPath(state.categories, materialsById.get(row.materialId)?.categoryId ?? "")} />
            ))}
          </ul>
        )}
      </section>
      {layout !== "desktop" && params.get("item") ? (
        <LowStockItem itemId={params.get("item") ?? ""} />
      ) : null}
    </div>
  );
}

function LowStockItem({ itemId }: { itemId: string }) {
  const { state } = useInventory();
  const material = state.materials.find((item) => item.id === itemId);
  if (!material) return null;
  return (
    <ItemPane>
      <MaterialDetailDialog
        presentation="screen"
        material={material}
        onClose={() => pushSearchParams((next) => next.delete("item"))}
        onAct={(type) => {
          window.location.hash = `#/move?type=${type}&material=${encodeURIComponent(material.id)}`;
        }}
        onEdit={() => {
          window.location.hash = `#/materials?item=${encodeURIComponent(material.id)}`;
        }}
      />
    </ItemPane>
  );
}

function HistoryRow({ row, material, category }: { row: RestockLog; material: Material | undefined; category: string }) {
  const when = formatSydneyDate(row.restockedAt);
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-white px-3 py-3 ring-1 ring-[#e7eef4]">
      {material ? <NeedsRestockMark materialId={material.id} /> : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-medium text-[#2b2b2b]">{material ? materialName(material) : "Missing product"}</p>
          <p className="text-sm font-medium text-[#12609e]">Restocked {when}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          {[material?.sku, material?.czCode, category || "Uncategorised"].filter(Boolean).join(" · ")}
        </p>
      </div>
    </li>
  );
}
