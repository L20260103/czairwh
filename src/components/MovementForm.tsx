import { useMemo, useState, type FormEvent } from "react";

import { FormField } from "@/components/common";
import { ScanField } from "@/components/ScanField";
import { MovementLocationField } from "@/components/MovementLocationField";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { displayStoredText, formatAud, joinMeta, locationText, materialName, movementTypeLabel } from "@/lib/format";
import { defaultOperatorName, defaultRecipientName, supplierCodesByMaterial } from "@/lib/inventory/catalog";
import { formatQty, getJobBalance, getOnHand, validateMovement } from "@/lib/inventory/inventory";
import { specSearchText } from "@/lib/inventory/specs";
import { resolveScan, type ScanMatch } from "@/lib/inventory/scan";
import type { MovementDraft, MovementErrors, MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";
import { useRecordMovement } from "@/store/useRecordMovement";

const MOVEMENT_TYPES: { id: MovementType; label: string; hint: string }[] = [
  { id: "receipt", label: "Receipt", hint: "Goods in, opening stock, or a gain" },
  { id: "issue", label: "Issue", hint: "Issued to a job" },
  { id: "return", label: "Return", hint: "Unused goods back from a job" },
];

/** 入库 / 出库 / 退库表单 + 右侧预览。 */
export function MovementForm({
  initialType,
  initialMaterialId,
  unknownMaterial,
  onMaterialChange,
}: {
  initialType: MovementType;
  initialMaterialId: string;
  unknownMaterial: boolean;
  onMaterialChange: (materialId: string) => void;
}) {
  const { state } = useInventory();
  const { record, submitting } = useRecordMovement();
  const initialMaterialExists = state.materials.some((m) => m.id === initialMaterialId);
  const [type, setType] = useState<MovementType>(initialType);
  const [materialId, setMaterialId] = useState(initialMaterialExists ? initialMaterialId : "");
  const [materialQuery, setMaterialQuery] = useState("");
  const [quantity, setQuantity] = useState("");
  const [operator, setOperator] = useState(() => defaultOperatorName(state.employees));
  const [jobNumber, setJobNumber] = useState("");
  const [recipient, setRecipient] = useState(defaultRecipientName);
  const [supplierId, setSupplierId] = useState("none");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scanMatches, setScanMatches] = useState<ScanMatch[]>([]);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  function applyScanned(id: string) {
    if (id === materialId) {
      const current = Number(quantity);
      setQuantity(String(Number.isFinite(current) && current > 0 ? current + 1 : 1));
    } else {
      selectMaterial(id);
      setQuantity("1");
    }
    setScanMatches([]);
    setScanMessage(null);
  }

  function handleScan(code: string) {
    const matches = resolveScan(code, state.materials, state.supplierProducts);
    if (matches.length === 1) {
      applyScanned(matches[0].material.id);
      return;
    }
    if (matches.length > 1) {
      setScanMatches(matches);
      setScanMessage("Several materials use that code. Choose one.");
      return;
    }
    setScanMatches([]);
    setScanMessage(`No material for ${code}.`);
  }

  function selectMaterial(id: string) {
    setMaterialId(id);
    onMaterialChange(id);
  }

  const draft: MovementDraft = {
    type,
    materialId,
    quantity,
    operator,
    jobNumber,
    recipient,
    supplierId: supplierId === "none" ? "" : supplierId,
    reference,
    notes,
    locationCode,
  };
  // 每次渲染都校验一遍，用来显示预览和错误。
  const validation = validateMovement(state, draft, new Date().toISOString());
  const errors: MovementErrors = validation.ok ? {} : validation.errors;
  const material = state.materials.find((m) => m.id === materialId);
  const onHand = material ? getOnHand(state, material.id) : 0;
  const jobBalance = material && jobNumber.trim() ? getJobBalance(state, material.id, jobNumber) : null;

  /** 提交过之后才显示错误；force = true 时（该字段已填写）立即显示。 */
  function fieldError(field: keyof MovementErrors, force = false): string | undefined {
    if (!submitted && !force) return undefined;
    return errors[field];
  }

  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const candidates = useMemo(() => {
    const q = materialQuery.trim().toLowerCase();
    return state.materials
      .filter((m) => m.active || m.id === materialId)
      .filter((m) =>
        q
          ? `${m.sku} ${m.czCode} ${m.nameEn} ${locationText(m.location)} ${specSearchText(m.specs)} ${supplierCodes.get(m.id) ?? ""}`
              .toLowerCase()
              .includes(q)
          : true,
      )
      .slice(0, 12);
  }, [materialId, materialQuery, state.materials, supplierCodes]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (submitting) return;
    if (!validation.ok) {
      setSubmitError(errors.form ?? errors.recipient ?? null);
      return;
    }
    const result = await record(draft);
    if (!result) return;
    if (!result.ok) {
      setSubmitError(result.errors.form ?? result.errors.quantity ?? result.errors.jobNumber ?? result.errors.recipient ?? null);
      return;
    }
    setSubmitError(null);
    setQuantity("");
    setNotes("");
    setRecipient(defaultRecipientName());
    setOperator(defaultOperatorName(state.employees));
    setSubmitted(false);
  }

  const submitLabel = type === "receipt" ? "Save receipt" : type === "issue" ? "Save issue" : "Save return";

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="rounded-xl bg-white p-4 ring-1 ring-foreground/10 sm:p-5">
        <ScanField
          autoFocus
          onScan={handleScan}
          matches={scanMatches}
          message={scanMessage}
          onPick={applyScanned}
          onDismiss={() => {
            setScanMatches([]);
            setScanMessage(null);
          }}
        />
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Movement type">
          {MOVEMENT_TYPES.map((option) => {
            const checked = type === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => {
                  setType(option.id);
                  setRecipient(defaultRecipientName());
                }}
                className={cn(
                  "rounded-lg border px-2 py-2 text-left",
                  checked ? "border-[#1f5f78] bg-[#f3f8fb]" : "border-[#d5dee6] bg-white",
                )}
              >
                <span className="block text-sm font-semibold text-[#1c3144]">{option.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{option.hint}</span>
              </button>
            );
          })}
        </div>
        {fieldError("type") ? <p className="mt-2 text-xs text-destructive">{fieldError("type")}</p> : null}
        {unknownMaterial ? (
          <p className="mt-3 text-xs text-[#8a4b16]" role="status">
            The material in this link is not in Products. Choose another.
          </p>
        ) : null}

        <div className="mt-4 grid gap-4">
          <FormField
            label="Material"
            htmlFor="material-search"
            error={fieldError("materialId")}
            hint="Search SKU, name, supplier code, location, or model. Inactive materials stay hidden."
          >
            <Input
              id="material-search"
              value={materialQuery}
              onChange={(event) => setMaterialQuery(event.target.value)}
              placeholder="Search 22mm or CZ-CU"
              className="h-11"
              autoComplete="off"
              aria-invalid={!!fieldError("materialId")}
            />
          </FormField>
          <ul
            className="grid max-h-40 gap-1 overflow-auto rounded-lg border border-[#d5dee6] p-1 sm:max-h-56"
            aria-label="Material matches"
          >
            {candidates.length === 0 ? (
              <li className="px-2 py-3 text-sm text-muted-foreground">No matching materials.</li>
            ) : (
              candidates.map((candidate) => {
                const selected = candidate.id === materialId;
                return (
                  <li key={candidate.id}>
                    <button
                      type="button"
                      onClick={() => selectMaterial(candidate.id)}
                      className={cn(
                        "flex w-full items-start justify-between gap-3 rounded-md px-2 py-2 text-left",
                        selected ? "bg-[#e7f2f6]" : "hover:bg-[#f4f7f9]",
                      )}
                      aria-pressed={selected}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{materialName(candidate)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {joinMeta([candidate.czCode, candidate.sku, displayStoredText(locationText(candidate.location))])}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
                        {formatQty(getOnHand(state, candidate.id))} {getUnit(candidate.unit).label}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <FormField
            label="Quantity"
            htmlFor="quantity"
            error={fieldError("quantity", quantity.trim().length > 0)}
            hint={
              material
                ? `Unit ${getUnit(material.unit).label}. ${getUnit(material.unit).integer ? "Whole numbers only" : "Up to two decimal places"}. Cannot be 0 or negative.`
                : "Choose a material first."
            }
          >
            <Input
              id="quantity"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder={material && !getUnit(material.unit).integer ? "e.g. 2.5" : "e.g. 2"}
              className="h-11 tabular-nums"
              autoComplete="off"
              aria-invalid={!!fieldError("quantity", quantity.trim().length > 0)}
            />
          </FormField>

          {type !== "receipt" ? (
            <FormField
              label="Job"
              htmlFor="job-number"
              error={fieldError("jobNumber", jobNumber.trim().length > 0)}
              hint="Typed in. There is no fixed job-number format yet."
            >
              <Input
                id="job-number"
                value={jobNumber}
                onChange={(event) => setJobNumber(event.target.value)}
                placeholder="e.g. CZ-JOB-2401"
                className="h-11"
                autoComplete="off"
                aria-invalid={!!fieldError("jobNumber", jobNumber.trim().length > 0)}
              />
            </FormField>
          ) : null}

          {type === "issue" ? (
            <FormField
              label="Recipient"
              htmlFor="recipient"
              error={fieldError("recipient")}
              hint="Required for an issue. Choose active staff. The previous recipient is not filled in."
            >
              <EmployeeNameSelect
                id="recipient"
                label="Recipient"
                value={recipient}
                onChange={setRecipient}
                employees={state.employees}
                placeholder="Select recipient"
                invalid={!!fieldError("recipient")}
              />
            </FormField>
          ) : null}

          {type === "return" ? (
            <FormField
              label="Returned by"
              htmlFor="recipient"
              error={fieldError("recipient")}
              hint="Required. Choose active staff. The previous person is not filled in."
            >
              <EmployeeNameSelect
                id="recipient"
                label="Returned by"
                value={recipient}
                onChange={setRecipient}
                employees={state.employees}
                placeholder="Select who returned it"
                invalid={!!fieldError("recipient")}
              />
            </FormField>
          ) : null}

          {type === "receipt" ? (
            <FormField
              label="Reference (optional)"
              htmlFor="reference"
              error={fieldError("reference")}
              hint="Delivery note or other reference."
            >
              <Input
                id="reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="e.g. DN-1102"
                className="h-11"
                autoComplete="off"
              />
            </FormField>
          ) : null}

          {type === "receipt" ? (
            <FormField label="Supplier (optional)" htmlFor="movement-supplier" error={fieldError("supplierId")} hint="You can record which supplier sent the goods.">
              <OptionSelect
                id="movement-supplier"
                label="Supplier"
                value={supplierId}
                onChange={setSupplierId}
                options={[
                  { value: "none", label: state.suppliers.length === 0 ? "No suppliers yet" : "No supplier" },
                  ...state.suppliers.map((supplier) => {
                    const offer = state.supplierProducts
                      .filter((item) => item.supplierId === supplier.id && item.materialId === materialId)
                      .sort((a, b) => a.priceExGst - b.priceExGst)[0];
                    const label = offer
                      ? `${supplier.name}${offer.supplierCode ? ` · ${offer.supplierCode}` : ""} · ${formatAud(offer.priceExGst)}`
                      : supplier.name;
                    return { value: supplier.id, label };
                  }),
                ]}
              />
            </FormField>
          ) : null}

          <MovementLocationField
            id="movement-location"
            type={type}
            materialId={materialId}
            value={locationCode}
            onChange={setLocationCode}
          />

          <FormField
            label="Operator"
            htmlFor="operator"
            error={fieldError("operator")}
            hint="Choose active staff. A value that is not on the list stays until you pick someone else. There is no sign-in, so this name does not prove who did it."
          >
            <EmployeeNameSelect
              id="operator"
              label="Operator"
              value={operator}
              onChange={setOperator}
              employees={state.employees}
              placeholder="Select operator"
              invalid={!!fieldError("operator")}
            />
          </FormField>

          <FormField label="Notes (optional)" htmlFor="notes" error={fieldError("notes")}>
            <Textarea
              id="notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="e.g. level 2 plant room, or why this looks like the previous line"
              className="min-h-20"
            />
          </FormField>
        </div>

        {fieldError("form") || submitError ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {fieldError("form") || submitError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit" className="h-11 px-5" disabled={submitting} data-testid="submit-movement">
            {submitting ? "Saving…" : submitLabel}
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">
            Quantity, material, and type cannot be changed after saving. Operator, job, recipient, reference, and notes can be edited in History. A quantity of 0, a negative, more than on hand, or a return above what the job issued is not saved.
          </p>
        </div>
      </div>

      <aside className="h-fit rounded-xl bg-[#1c3144] p-4 text-[#e7eef5] xl:sticky xl:top-28">
        <p className="text-xs tracking-wide text-[#b7c6d4]">Preview</p>
        {material ? (
          <div className="mt-3 space-y-3">
            <div>
              <span className="text-base font-semibold">{materialName(material)}</span>
              <p className="text-xs text-[#b7c6d4]">
                {joinMeta([material.sku, displayStoredText(locationText(material.location))])}
              </p>
            </div>
            <div data-testid="stock-preview">
              <p className="text-xs text-[#b7c6d4]">On hand</p>
              <p className="text-3xl font-semibold tabular-nums">
                {formatQty(onHand)}
                <span className="ml-1 text-sm font-normal text-[#b7c6d4]">{getUnit(material.unit).label}</span>
              </p>
              <p className="text-xs text-[#b7c6d4]">Min {formatQty(material.minStock)}</p>
            </div>
            {type === "return" && jobBalance ? (
              <p className="text-xs leading-5 text-[#d7e4ee]">
                Issued on this job {formatQty(jobBalance.issued)}, returned {formatQty(jobBalance.returned)}, returnable {formatQty(jobBalance.returnable)}.
              </p>
            ) : null}
            {validation.ok ? (
              <p className="rounded-lg bg-[#274864] px-3 py-2 text-sm" role="status">
                {movementTypeLabel(type)} {formatQty(validation.value.quantity)} {getUnit(material.unit).label}
                <span className="mt-1 block tabular-nums text-[#f4e4d4]">
                  {formatQty(validation.value.before)} → {formatQty(validation.value.after)}
                </span>
              </p>
            ) : (
              <p className="text-xs leading-5 text-[#d7c4a4]">
                {errors.quantity ||
                  errors.jobNumber ||
                  errors.materialId ||
                  errors.operator ||
                  errors.recipient ||
                  "Fill in the required fields to see before and after."}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#b7c6d4]">Choose a material to see on hand and the result.</p>
        )}
      </aside>
    </form>
  );
}
