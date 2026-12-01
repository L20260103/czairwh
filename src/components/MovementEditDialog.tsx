import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/common";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { displayStoredText, formatMelbourneTime, materialName, movementTypeLabel } from "@/lib/format";
import { formatQty, MAX_LENGTH } from "@/lib/inventory/inventory";
import type { DerivedMovement, Material, MovementTextErrors } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { useInventory } from "@/store/InventoryProvider";

/** 只改一笔流水的文字。数量、物料、类型、时间和变动前后保持只读。 */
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
  const [errors, setErrors] = useState<MovementTextErrors>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const receipt = movement.type === "receipt";
  const unitLabel = material ? getUnit(material.unit).label : "";
  const signed = movement.type === "issue" ? `−${formatQty(movement.quantity)}` : `+${formatQty(movement.quantity)}`;
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || saving) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await saveMovementText(movement.id, { operator, jobNumber, recipient, reference, notes });
      if (!result.ok) {
        setErrors(result.errors);
        toast.error(result.errors.form ?? result.errors.recipient ?? "Fix the highlighted fields");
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
          <DialogDescription>
            You can change the operator, job, recipient, reference, and notes. Quantity, material, type, time, and the before and after quantities stay fixed. On hand is still the sum of every movement.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-3" noValidate>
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
            <div>
              <dt className="text-muted-foreground">Quantity</dt>
              <dd className="tabular-nums">
                {signed} {unitLabel}
              </dd>
            </div>
            <div>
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
              label="Operator"
              htmlFor="movement-edit-operator"
              error={errors.operator}
              hint={`Choose active staff. Required, up to ${MAX_LENGTH.operator} characters. A current value that is not on the list is kept.`}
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
              hint={receipt ? "Receipts do not store a job number." : `Required for issues and returns, up to ${MAX_LENGTH.job} characters.`}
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
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={movement.type === "return" ? "Returned by" : "Recipient"}
              htmlFor="movement-edit-recipient"
              error={errors.recipient}
              hint={
                receipt
                  ? "Receipts do not store a recipient."
                  : movement.type === "issue"
                    ? `Required for an issue, up to ${MAX_LENGTH.recipient} characters.`
                    : `Required. Choose who returned it. Up to ${MAX_LENGTH.recipient} characters.`
              }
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
              hint={`Optional, up to ${MAX_LENGTH.reference} characters. The supplier shown above is not edited here.`}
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

          <FormField label="Notes" htmlFor="movement-edit-notes" error={errors.notes} hint={`Optional, up to ${MAX_LENGTH.notes} characters.`}>
            <Textarea
              id="movement-edit-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="e.g. a note that was missing at the time"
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
