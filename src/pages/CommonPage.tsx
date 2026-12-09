import { useMemo, useState } from "react";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { CommonStar } from "@/components/CommonStar";
import { NeedsRestockMark } from "@/components/NeedsRestockMark";
import { ItemPane } from "@/components/ItemPane";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { EmptyState, PageHeader } from "@/components/common";
import { SwipeRow } from "@/components/SwipeRow";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bilingualLabel, materialName, movementTypeLabel } from "@/lib/format";
import { categoriesInTreeOrder, categoryPath } from "@/lib/inventory/catalog";
import { formatQty, onHandCentsByMaterial, fromCents } from "@/lib/inventory/inventory";
import type { InventoryState, Material, MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useAppLayout } from "@/lib/layout";
import { pushSearchParams, useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";

function compareMaterialNames(a: Material, b: Material): number {
  const byName = materialName(a).localeCompare(materialName(b), "en", { numeric: true, sensitivity: "base" });
  if (byName !== 0) return byName;
  return a.czCode.localeCompare(b.czCode, "en");
}

function commonGroups(state: InventoryState): { id: string; label: string; materials: Material[] }[] {
  const wanted = new Set(state.commonItems);
  const byCategory = new Map<string, Material[]>();
  for (const material of state.materials) {
    const code = material.czCode.trim();
    if (!code || !wanted.has(code)) continue;
    const list = byCategory.get(material.categoryId) ?? [];
    list.push(material);
    byCategory.set(material.categoryId, list);
  }

  const groups: { id: string; label: string; materials: Material[] }[] = [];
  for (const { category } of categoriesInTreeOrder(state.categories)) {
    const materials = byCategory.get(category.id);
    if (!materials) continue;
    materials.sort(compareMaterialNames);
    groups.push({
      id: category.id,
      label: categoryPath(state.categories, category.id) || bilingualLabel(category.nameZh, category.nameEn) || "Uncategorised",
      materials,
    });
    byCategory.delete(category.id);
  }

  const leftover = [...byCategory.values()].flat();
  if (leftover.length > 0) {
    leftover.sort(compareMaterialNames);
    groups.push({ id: "uncategorised", label: "Uncategorised", materials: leftover });
  }
  return groups;
}

/** Frequently used items (#/common). Stars are stored in app_settings.common_items. */
export function CommonPage() {
  const { state } = useInventory();
  const layout = useAppLayout();
  const params = useSearchParams();
  const groups = useMemo(() => commonGroups(state), [state]);
  const onHand = useMemo(() => onHandCentsByMaterial(state), [state]);
  const [acting, setActing] = useState<{ material: Material; type: MovementType } | null>(null);
  const count = groups.reduce((sum, group) => sum + group.materials.length, 0);

  return (
    <div data-testid="common-page">
      <PageHeader title="Common" />
      {count === 0 ? (
        <EmptyState title="No common items yet" />
      ) : (
        <div className="grid gap-6">
          <p className="hidden text-xs text-muted-foreground lg:block">
            {count} {count === 1 ? "item" : "items"}
          </p>
          {groups.map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h2 className="mb-2 text-sm font-semibold text-[#1c3144]">{group.label}</h2>
              <div className="hidden rounded-xl bg-white ring-1 ring-foreground/10 lg:block">
                <Table aria-label={group.label}>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <span className="sr-only">Common</span>
                      </TableHead>
                      <TableHead className="w-[8rem]">CZ code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="w-[7rem]">On hand</TableHead>
                      <TableHead className="w-[7rem]">Unit</TableHead>
                      <TableHead className="w-[16rem]">Record</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.materials.map((material) => {
                      const unit = getUnit(material.unit);
                      return (
                        <TableRow key={material.id} data-testid="common-row" data-cz-code={material.czCode}>
                          <TableCell>
                            <CommonStar czCode={material.czCode} />
                            <NeedsRestockMark materialId={material.id} />
                          </TableCell>
                          <TableCell className="font-medium tabular-nums">{material.czCode}</TableCell>
                          <TableCell className="whitespace-normal font-medium">{materialName(material)}</TableCell>
                          <TableCell className="text-base font-semibold tabular-nums">
                            {formatQty(fromCents(onHand.get(material.id) ?? 0))}
                          </TableCell>
                          <TableCell>{unit.label}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <RecordButtons onAct={(type) => setActing({ material, type })} />
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <ul className="app-inset-list overflow-hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] lg:hidden">
                {group.materials.map((material) => {
                  const unit = getUnit(material.unit);
                  return (
                    <li key={material.id} data-testid="common-row" data-cz-code={material.czCode}>
                    <SwipeRow
                      className="oui-swipe"
                      actions={[
                        {
                          label: "Issue",
                          onClick: () => {
                            window.location.hash = `#/move?type=issue&material=${encodeURIComponent(material.id)}`;
                          },
                        },
                        {
                          label: "Receipt",
                          tone: "neutral",
                          onClick: () => {
                            window.location.hash = `#/move?type=receipt&material=${encodeURIComponent(material.id)}`;
                          },
                        },
                      ]}
                    >
                    <div className="catalogue-phone-line">
                      <CommonStar czCode={material.czCode} className="size-[26px] text-[15px]" />
                      <button
                        type="button"
                        className="min-w-0 py-0.5 text-left"
                        onClick={() => pushSearchParams((next) => next.set("item", material.id))}
                      >
                        <h3 className="oui-name-2 text-[14.5px] font-semibold text-[#1d1d1f]">{materialName(material)}</h3>
                        <p className="mt-0.5 truncate text-[12px] text-[#86868b] tabular-nums">{material.czCode}</p>
                      </button>
                      <div className="flex items-start gap-1">
                        <NeedsRestockMark materialId={material.id} />
                        <p className="catalogue-phone-qty">
                          <b>{formatQty(fromCents(onHand.get(material.id) ?? 0))}</b>
                          <span>{unit.label}</span>
                        </p>
                      </div>
                    </div>
                    </SwipeRow>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {layout !== "desktop" && params.get("item") ? (
        <CommonItem itemId={params.get("item") ?? ""} />
      ) : null}
      {acting && layout === "desktop" ? (
        <CatalogueMovementDialog
          key={`${acting.type}:${acting.material.id}`}
          material={acting.material}
          type={acting.type}
          onClose={() => setActing(null)}
          onRecorded={() => setActing(null)}
        />
      ) : null}
    </div>
  );
}

function CommonItem({ itemId }: { itemId: string }) {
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

function RecordButtons({ onAct, block }: { onAct: (type: MovementType) => void; block?: boolean }) {
  return (
    <>
      {(["receipt", "issue", "return"] as const).map((type) => (
        <Button
          key={type}
          type="button"
          variant="outline"
          size="sm"
          className={cn("h-9 bg-white", block && "w-full")}
          data-testid={`common-${type}`}
          onClick={() => onAct(type)}
        >
          {movementTypeLabel(type)}
        </Button>
      ))}
    </>
  );
}
