import { useState } from "react";

import { PageHeader } from "@/components/common";
import { MovementForm } from "@/components/MovementForm";
import { MovementList } from "@/components/MovementList";
import { bilingualLabel } from "@/lib/format";
import { DUPLICATE_WINDOW_MS, movementsNewestFirst } from "@/lib/inventory/inventory";
import type { MovementType } from "@/lib/inventory/types";
import { Link, useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";

function parseMovementType(value: string | null): MovementType {
  return value === "issue" || value === "return" || value === "receipt" ? value : "receipt";
}

/** 出入库（#/move?type=receipt|issue|return&material=…）。链接参数变了就整页重建表单。 */
export function MovePage() {
  const params = useSearchParams();
  const initialType = parseMovementType(params.get("type"));
  const initialMaterialId = params.get("material") ?? "";
  return (
    <MovePageContent
      key={`${initialType}:${initialMaterialId}`}
      initialType={initialType}
      initialMaterialId={initialMaterialId}
    />
  );
}

function MovePageContent({ initialType, initialMaterialId }: { initialType: MovementType; initialMaterialId: string }) {
  const { state } = useInventory();
  const [selectedMaterialId, setSelectedMaterialId] = useState(initialMaterialId);
  const unknownMaterial = !!initialMaterialId && !state.materials.some((m) => m.id === initialMaterialId);
  const recent = movementsNewestFirst(state)
    .filter((row) => (selectedMaterialId ? row.materialId === selectedMaterialId : true))
    .slice(0, 8);
  const selectedMaterial = state.materials.find((m) => m.id === selectedMaterialId);

  return (
    <div>
      <PageHeader title="Stock">
        Stock changes only when you record a movement. If the quantity, material, or type is wrong, record another movement. Operator, job, recipient, reference, and notes can be changed on the History page. An identical entry within {DUPLICATE_WINDOW_MS / 1000} seconds is blocked so a double tap is not saved twice.
      </PageHeader>
      <MovementForm
        initialType={initialType}
        initialMaterialId={initialMaterialId}
        unknownMaterial={unknownMaterial}
        onMaterialChange={setSelectedMaterialId}
      />
      <section className="mt-6 min-w-0 rounded-xl bg-white p-4 ring-1 ring-foreground/10">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="min-w-0 flex-1 break-words font-semibold text-[#1c3144]">
            {selectedMaterial ? `Recent history for ${bilingualLabel(selectedMaterial.nameZh, selectedMaterial.nameEn)}` : "Recent history"}
          </h2>
          <Link
            href={selectedMaterial ? `/history?material=${selectedMaterial.id}` : "/history"}
            className="text-sm text-[#1f5f78]"
          >
            View in History
          </Link>
        </div>
        <MovementList rows={recent} materials={state.materials} suppliers={state.suppliers} />
      </section>
    </div>
  );
}
