import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Supplier, SupplierErrors } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

/** 新增或编辑供应商主档。报价在物料里维护。 */
export function SupplierDialog({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const { saveSupplier, removeSupplier } = useInventory();
  const [name, setName] = useState(supplier?.name ?? "");
  const [contact, setContact] = useState(supplier?.contact ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [errors, setErrors] = useState<SupplierErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveSupplier({ name, contact, notes }, supplier?.id);
      if (!result.ok) {
        setErrors(result.errors);
        toast.error(result.errors.form ?? "Fix the highlighted fields");
        return;
      }
      toast.success(supplier ? "Supplier updated" : "Supplier added");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!supplier) return;
    const result = await removeSupplier(supplier.id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Supplier deleted");
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg" style={{ maxWidth: "32rem" }}>
        <DialogHeader>
          <DialogTitle>{supplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
          <DialogDescription>This is the supplier record. Their code, product name, and ex-GST price are stored on the material.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <FormField label="Name" htmlFor="supplier-name" error={errors.name}>
            <Input id="supplier-name" value={name} onChange={(event) => setName(event.target.value)} className="h-11" />
          </FormField>
          <FormField label="Contact" htmlFor="supplier-contact" error={errors.contact} hint="Phone, email, or other contact text. Optional.">
            <Input id="supplier-contact" value={contact} onChange={(event) => setContact(event.target.value)} className="h-11" />
          </FormField>
          <FormField label="Notes" htmlFor="supplier-notes" error={errors.notes}>
            <Textarea id="supplier-notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </FormField>
          {errors.form ? <p className="text-sm text-destructive">{errors.form}</p> : null}
          <DialogFooter>
            {supplier && !confirmDelete ? (
              <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save supplier"}
            </Button>
          </DialogFooter>
          {confirmDelete ? (
            <div className="rounded-lg bg-[#fff1ef] p-3 text-sm text-[#8d2f2f]">
              <p>A supplier with prices or receipts cannot be deleted.</p>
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
