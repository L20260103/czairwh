import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { displayStoredText, formatMelbourneTime, materialName, movementTypeLabel } from "@/lib/format";
import { formatQty } from "@/lib/inventory/inventory";
import type { DerivedMovement, Material, MovementTextErrors } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { useInventory } from "@/store/InventoryProvider";

/** Correct the text or the quantity of one movement. Material, type, and time stay as posted. */
export function MovementEditDialog({
  movement,
  material,
  supplierLabel,
  onClose,
}: {
  movement: DerivedMovement;
  material?: Material;
  supplierLabel: string;
  onClose: () => void;
}) {
  const { state, saveMovementText } = useInventory();
  const [operator, setOperator] = useState(() => displayStoredText(movement.operator));
  const [jobNumber, setJobNumber] = useState(() => displayStoredText(movement.jobNumber));
  const [recipient, setRecipient] = useState(() => displayStoredText(movement.recipient));
  const [reference, setReference] = useState(() => displayStoredText(movement.reference));
  const [notes, setNotes] = useState(() => displayStoredText(movement.notes));
  const [quantity, setQuantity] = useState(() => formatQty(movement.quantity));
  const [errors, setErrors] = useState<MovementTextErrors>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const receipt = movement.type === "receipt";
  const unitLabel = material ? getUnit(material.unit).label : "";
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || saving) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveMovementText(movement.id, { operator, jobNumber, recipient, reference, notes, quantity });
      if (!result.ok) {
        setErrors(result.errors);
        toast.error(result.errors.form ?? result.errors.quantity ?? result.errors.notes ?? result.errors.recipient ?? "Fix the highlighted fields");
        return;
      }
      toast.success("Movement updated");
      onClose();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg" style={{ maxWidth: "32rem" }}>
        <DialogHeader>
          <DialogTitle>Edit movement</DialogTitle>
          <DialogDescription className="sr-only">Edit movement</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-3" noValidate data-testid="movement-edit-form">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-[#f4f7f9] p-2.5 text-xs" data-locked-fields="true">
            <div>
              <dt className="text-muted-foreground">Time</dt>
              <dd>{formatMelbourneTime(movement.at)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Type</dt>
              <dd>{movementTypeLabel(movement.type)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">Material</dt>
              <dd>{material ? `${materialName(material)} · ${material.sku}` : "Missing material"}</dd>
              <dd className="text-muted-foreground">
                {movement.locationCode.trim() ? `Location ${displayStoredText(movement.locationCode)}` : "No location"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">Before → after</dt>
              <dd className="tabular-nums">
                {formatQty(movement.derivedBefore)} → {formatQty(movement.derivedAfter)} {unitLabel}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">Supplier</dt>
              <dd>{supplierLabel || "—"}</dd>
            </div>
          </dl>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Quantity"
              htmlFor="movement-edit-quantity"
              error={errors.quantity}
              hint={unitLabel || undefined}
            >
              <Input
                id="movement-edit-quantity"
                inputMode="decimal"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                placeholder={material && !getUnit(material.unit).integer ? "e.g. 2.5" : "e.g. 2"}
                className="h-11 tabular-nums"
                autoComplete="off"
                aria-invalid={!!errors.quantity}
                data-testid="movement-edit-quantity"
              />
            </FormField>

            <FormField
              label="Operator"
              htmlFor="movement-edit-operator"
              error={errors.operator}
            >
              <EmployeeNameSelect
                id="movement-edit-operator"
                label="Operator"
                value={operator}
                onChange={setOperator}
                employees={state.employees}
                placeholder="Select operator"
                invalid={!!errors.operator}
              />
            </FormField>

            <FormField
              label="Job"
              htmlFor="movement-edit-job"
              error={errors.jobNumber}
            >
              <Input
                id="movement-edit-job"
                value={receipt ? "" : jobNumber}
                onChange={(event) => setJobNumber(event.target.value)}
                placeholder={receipt ? "No job on a receipt" : "e.g. CZ-JOB-2401"}
                className="h-11"
                autoComplete="off"
                readOnly={receipt}
                disabled={receipt}
                aria-invalid={!!errors.jobNumber}
                data-editable={receipt ? "false" : "true"}
              />
            </FormField>

            <FormField
              label={movement.type === "return" ? "Returned by" : "Recipient"}
              htmlFor="movement-edit-recipient"
              error={errors.recipient}
            >
              {receipt ? (
                <Input
                  id="movement-edit-recipient"
                  value=""
                  placeholder="No recipient on a receipt"
                  className="h-11"
                  readOnly
                  disabled
                  data-editable="false"
                />
              ) : (
                <EmployeeNameSelect
                  id="movement-edit-recipient"
                  label={movement.type === "return" ? "Returned by" : "Recipient"}
                  value={recipient}
                  onChange={setRecipient}
                  employees={state.employees}
                  placeholder={movement.type === "return" ? "Select who returned it" : "Who took the goods"}
                  invalid={!!errors.recipient}
                />
              )}
            </FormField>

            <FormField
              label="Reference"
              htmlFor="movement-edit-reference"
              error={errors.reference}
            >
              <Input
                id="movement-edit-reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="e.g. DN-1102"
                className="h-11"
                autoComplete="off"
                aria-invalid={!!errors.reference}
                data-editable="true"
              />
            </FormField>
          </div>

          <FormField label="Notes" htmlFor="movement-edit-notes" error={errors.notes}>
            <Textarea
              id="movement-edit-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder=""
              className="min-h-16"
              aria-invalid={!!errors.notes}
              data-editable="true"
            />
          </FormField>

          {errors.form ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.form}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
