import { Fragment } from "react";

import { CommonStar } from "@/components/CommonStar";
import { NeedsRestockMark } from "@/components/NeedsRestockMark";
import { MovementList } from "@/components/MovementList";
import { Button } from "@/components/ui/button";
import { queueLabels } from "@/pages/LabelsPage";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LocationChips } from "@/components/LocationChips";
import { displayStoredText, formatAud, formatSydneyDate, joinMeta, locationText, materialName, movementTypeLabel } from "@/lib/format";
import { categoryPath, supplierName } from "@/lib/inventory/catalog";
import { formatQty, getOnHand, movementsNewestFirst, stockedMaterialIds } from "@/lib/inventory/inventory";
import { visibleSpecEntries } from "@/lib/inventory/specs";
import type { Material, MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { useInventory } from "@/store/InventoryProvider";

/** 物料详情：库存、报价、技术参数、最近流水，以及入库 / 出库 / 退库。 */
export function MaterialDetailDialog({
  material,
  onClose,
  onAct,
  onEdit,
  presentation = "dialog",
}: {
  material: Material;
  onClose: () => void;
  onAct: (type: MovementType) => void;
  onEdit: () => void;
  /** Full-screen app page. The shell supplies the back arrow. */
  presentation?: "dialog" | "screen";
}) {
  const { state } = useInventory();
  const onHand = getOnHand(state, material.id);
  const stocked = stockedMaterialIds(state).has(material.id);
  const unit = getUnit(material.unit);
  const offers = state.supplierProducts
    .filter((offer) => offer.materialId === material.id)
    .slice()
    .sort((a, b) => a.priceExGst - b.priceExGst || a.supplierProductName.localeCompare(b.supplierProductName, "zh"));
  const specs = visibleSpecEntries(material.specs);
  const recent = movementsNewestFirst(state)
    .filter((row) => row.materialId === material.id)
    .slice(0, 8);
  const materials = state.materials.some((item) => item.id === material.id) ? state.materials : [...state.materials, material];

  const body = (
    <>
      {presentation === "screen" ? (
        <div className="flex items-start gap-2">
          <CommonStar czCode={material.czCode} />
          <NeedsRestockMark materialId={material.id} />
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-[#1c3144]">{materialName(material)}</h2>
            <p className="text-sm text-muted-foreground">
              {joinMeta([material.sku, material.czCode, categoryPath(state.categories, material.categoryId) || "Uncategorised", displayStoredText(locationText(material.location))])}
            </p>
          </div>
        </div>
      ) : null}

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">On hand</p>
            <p className="text-3xl font-semibold whitespace-nowrap tabular-nums text-[#1c3144]" data-testid="detail-stock">
              {formatQty(onHand)}
              <span className="ml-1 text-sm font-normal text-muted-foreground">{unit.label}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {stocked ? `Min ${formatQty(material.minStock)}` : "No movements yet"}
              {material.active ? "" : " · Inactive"}
            </p>
          </div>
          <div className={presentation === "screen" ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2"}>
            <Button
              type="button"
              variant="outline"
              className="h-11 bg-white"
              onClick={() => {
                queueLabels([material.id]);
                window.location.hash = "#/labels";
              }}
            >
              Print label
            </Button>
            {(["receipt", "issue", "return"] as const).map((type) => (
              <Button key={type} type="button" variant="outline" className="h-11 bg-white" onClick={() => onAct(type)}>
                {movementTypeLabel(type)}
              </Button>
            ))}
          </div>
        </div>

        <section>
          <h3 className="text-sm font-semibold text-[#1c3144]">Location</h3>
          <div className="mt-2">
            <LocationChips materialId={material.id} emptyLabel="Not on the warehouse map." />
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1c3144]">Supplier prices</h3>
          <p className="mt-1 text-xs text-muted-foreground">Prices exclude GST.</p>
          {offers.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No supplier prices yet.</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {offers.map((offer) => (
                <li key={offer.id} className="rounded-lg bg-[#f4f8fa] px-3 py-2 text-sm">
                  <p className="font-medium text-[#1c3144]">{supplierName(state.suppliers, offer.supplierId)}</p>
                  <p className="text-muted-foreground">
                    {joinMeta([offer.supplierCode, offer.supplierProductName])}
                  </p>
                  <p className="mt-1 tabular-nums">
                    {formatAud(offer.priceExGst)} <span className="text-xs text-muted-foreground">ex GST</span>
                  </p>
                  {offer.notes ? <p className="mt-1 text-xs text-muted-foreground">{displayStoredText(offer.notes)}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1c3144]">Specs</h3>
          {specs.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No specs.</p>
          ) : (
            <dl className="mt-2 grid grid-cols-[minmax(6.5rem,10rem)_minmax(0,1fr)] gap-x-3 gap-y-2">
              {specs.map((entry) => (
                <Fragment key={entry.key}>
                  <dt className="text-[13px] font-medium leading-5 text-[#1c3144]">{entry.label.secondary || entry.label.primary}</dt>
                  <dd className="min-w-0 self-center break-words text-sm leading-5">{entry.text}</dd>
                </Fragment>
              ))}
            </dl>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1c3144]">Restock history</h3>
          {state.restockLogs.filter((row) => row.materialId === material.id).length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No restock history.</p>
          ) : (
            <ul className="mt-2 grid gap-1">
              {state.restockLogs
                .filter((row) => row.materialId === material.id)
                .sort((a, b) => (b.restockedAt ?? b.flaggedAt).localeCompare(a.restockedAt ?? a.flaggedAt))
                .map((row) => (
                  <li key={row.id} className="text-sm text-[#2b2b2b]">
                    {row.restockedAt ? `Restocked ${formatSydneyDate(row.restockedAt)}` : `Flagged ${formatSydneyDate(row.flaggedAt)}`}
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1c3144]">Recent history</h3>
          <div className="mt-2">
            <MovementList rows={recent} materials={materials} suppliers={state.suppliers} compact />
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="button" variant="outline" className="h-11 bg-white" onClick={onEdit}>
            Edit material
          </Button>
        </div>
    </>
  );

  if (presentation === "screen") {
    return (
      <div className="grid gap-4" data-testid="material-detail">
        {body}
      </div>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl" style={{ maxWidth: "48rem" }} data-testid="material-detail">
        <DialogHeader>
          <div className="flex items-start gap-2">
            <CommonStar czCode={material.czCode} />
            <NeedsRestockMark materialId={material.id} />
            <div className="min-w-0">
              <DialogTitle>{materialName(material)}</DialogTitle>
              <DialogDescription>
                {joinMeta([material.sku, material.czCode, categoryPath(state.categories, material.categoryId) || "Uncategorised", displayStoredText(locationText(material.location))])}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
