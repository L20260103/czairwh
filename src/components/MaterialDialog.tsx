import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common";
import { MobileDisclosure } from "@/components/MobileDisclosure";
import { MaterialSpecs } from "@/components/MaterialSpecs";
import { OptionSelect } from "@/components/OptionSelect";
import { SupplierOffersEditor } from "@/components/SupplierOffersEditor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { categorySelectOptions, validateOffers } from "@/lib/inventory/catalog";
import { hasMovements } from "@/lib/inventory/inventory";
import { normalizeSpecs, specEditRows, specsFromEditRows, type SpecEditRow } from "@/lib/inventory/specs";
import type { Material, MaterialErrors, SupplierOfferDraft } from "@/lib/inventory/types";
import { isUnitCode, LOCATION_SUGGESTIONS, UNITS, type UnitCode } from "@/lib/inventory/units";
import { useInventory } from "@/store/InventoryProvider";

/** 新增 / 编辑物料，以及这家物料的供应商报价。 */
export function MaterialDialog({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const { state, saveMaterial, removeMaterial } = useInventory();
  const [persistedId, setPersistedId] = useState(material?.id);
  const locked = persistedId ? hasMovements(state, persistedId) : false;
  const [nameEn, setNameEn] = useState(material?.nameEn ?? "");
  const [categoryId, setCategoryId] = useState(material?.categoryId ?? "none");
  const [unit, setUnit] = useState<UnitCode>(material?.unit ?? "piece");
  const [location, setLocation] = useState(material?.location ?? "");
  const [minStock, setMinStock] = useState(material ? String(material.minStock) : "0");
  const [note, setNote] = useState(material?.note ?? "");
  const [active, setActive] = useState(material?.active ?? true);
  const [specRows, setSpecRows] = useState<SpecEditRow[]>(() => specEditRows(material?.specs));
  const [specsTouched, setSpecsTouched] = useState(false);
  const [offers, setOffers] = useState<SupplierOfferDraft[]>(() =>
    state.supplierProducts
      .filter((offer) => offer.materialId === material?.id)
      .map((offer) => ({
        id: offer.id,
        key: offer.id,
        supplierId: offer.supplierId,
        supplierCode: offer.supplierCode,
        supplierProductName: offer.supplierProductName,
        price: String(offer.priceExGst),
        notes: offer.notes,
      })),
  );
  const [errors, setErrors] = useState<MaterialErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const others = state.supplierProducts.filter((offer) => offer.materialId !== persistedId && !offers.some((item) => item.id === offer.id));
    const checked = validateOffers(offers, state.suppliers, others);
    if (!checked.ok) {
      setErrors({ offers: checked.error });
      toast.error(checked.error);
      return;
    }
    if (specRows.some((row) => !row.key.trim() && row.value.trim())) {
      const message = "A spec value is missing its name.";
      setErrors({ form: message });
      toast.error(message);
      return;
    }
    const specs = specsTouched ? specsFromEditRows(specRows) : normalizeSpecs(material?.specs);
    setSaving(true);
    try {
      const result = await saveMaterial(
        { sku: material?.sku ?? "", nameZh: material?.nameZh ?? "", nameEn, categoryId, unit, location, minStock, note, active, specs },
        checked.value,
        persistedId,
      );
      if (!result.ok) {
        if (result.materialId) setPersistedId(result.materialId);
        setErrors(result.errors);
        toast.error(result.errors.form ?? result.errors.offers ?? "Fix the highlighted fields");
        return;
      }
      toast.success(persistedId ? "Material updated" : "Material added");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!persistedId) return;
    const result = await removeMaterial(persistedId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Material deleted");
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl" style={{ maxWidth: "42rem" }}>
        <DialogHeader>
          <DialogTitle>{persistedId ? "Edit material" : "Add material"}</DialogTitle>
          <DialogDescription className="sr-only">{persistedId ? "Edit material" : "Add material"}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <FormField label="SKU" htmlFor="sku">
            <Input id="sku" value={material?.sku || ""} readOnly className="h-11" />
          </FormField>
          <FormField label="Name" htmlFor="material-name" error={errors.nameEn}>
            <Input id="material-name" value={nameEn} onChange={(event) => setNameEn(event.target.value)} className="h-11" aria-invalid={!!errors.nameEn} required />
          </FormField>
          <MobileDisclosure title="Specs">
            <MaterialSpecs
              rows={specRows}
              onChange={(next) => {
                setSpecsTouched(true);
                setSpecRows(next);
              }}
            />
          </MobileDisclosure>
          <FormField label="Category" htmlFor="category" error={errors.categoryId}>
            {state.categories.length === 0 ? (
              <p className="text-sm text-[#8a4b16]">No categories yet.</p>
            ) : (
              <OptionSelect
                id="category"
                label="Category"
                value={categoryId}
                onChange={setCategoryId}
                options={[{ value: "none", label: "Choose a category" }, ...categorySelectOptions(state.categories)]}
              />
            )}
          </FormField>
          <FormField label="Unit" htmlFor="unit" error={errors.unit}>
            <OptionSelect
              id="unit"
              label="Unit"
              value={unit}
              disabled={locked}
              onChange={(value) => {
                if (isUnitCode(value)) setUnit(value);
              }}
              options={UNITS.map((item) => ({
                value: item.code,
                label: `${item.label} · ${item.integer ? "Whole number" : "Decimals"}`,
              }))}
            />
          </FormField>
          <MobileDisclosure title="Location and minimum" forceOpen={!!(errors.location || errors.minStock)}>
          <div className="grid gap-4">
          <FormField label="Location (optional)" htmlFor="location" error={errors.location}>
            <Input id="location" value={location} onChange={(event) => setLocation(event.target.value)} list="location-options" maxLength={40} className="h-11" aria-invalid={!!errors.location} />
            <datalist id="location-options">
              {LOCATION_SUGGESTIONS.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </FormField>
          <FormField label="Minimum" htmlFor="min-stock" error={errors.minStock}>
            <Input id="min-stock" inputMode="decimal" value={minStock} onChange={(event) => setMinStock(event.target.value)} className="h-11 tabular-nums" aria-invalid={!!errors.minStock} />
          </FormField>
          </div>
          </MobileDisclosure>
          <MobileDisclosure title="Notes" forceOpen={!!errors.note}>
          <FormField label="Notes" htmlFor="material-note" error={errors.note}>
            <Textarea id="material-note" value={note} onChange={(event) => setNote(event.target.value)} />
          </FormField>
          </MobileDisclosure>
          <MobileDisclosure title="Supplier prices" forceOpen={!!errors.offers}>
          <SupplierOffersEditor offers={offers} suppliers={state.suppliers} onChange={setOffers} />
          {errors.offers ? <p className="text-sm text-destructive">{errors.offers}</p> : null}
          </MobileDisclosure>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={active ? "default" : "outline"} onClick={() => setActive(true)}>
              Active
            </Button>
            <Button type="button" variant={active ? "outline" : "default"} onClick={() => setActive(false)}>
              Inactive
            </Button>
          </div>
          {errors.form ? <p className="text-sm text-destructive">{errors.form}</p> : null}
          <DialogFooter>
            {persistedId && !locked && !confirmDelete ? (
              <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || state.categories.length === 0}>
              {saving ? "Saving…" : "Save material"}
            </Button>
          </DialogFooter>
          {locked ? <p className="text-xs text-destructive">Cannot delete. This material has movements.</p> : null}
          {confirmDelete ? (
            <div className="rounded-lg bg-[#fff1ef] p-3 text-sm text-[#8d2f2f]">
              <p>Delete this product?</p>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
                <Button type="button" variant="destructive" onClick={() => void handleDelete()}>
                  Delete
                </Button>
              </div>
            </div>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}
