import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { FormField } from "@/components/common";
import { MobileDisclosure } from "@/components/MobileDisclosure";
import { ScanSearchField } from "@/components/ScanSearchField";
import { MovementLocationField } from "@/components/MovementLocationField";
import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { joinMeta, materialName, movementTypeLabel } from "@/lib/format";
import { formatPricePair } from "@/lib/gst";
import { cheapestSupplierOffer, defaultOperatorName, defaultRecipientName, formatOfferPriceInput, supplierCodesByMaterial, supplierNamesByMaterial } from "@/lib/inventory/catalog";
import { formatQty, getJobBalance, getOnHand, validateMovement } from "@/lib/inventory/inventory";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { resolveScan } from "@/lib/inventory/scan";
import { specSearchText } from "@/lib/inventory/specs";
import type { MovementDraft, MovementErrors, MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";
import { useRecordMovement } from "@/store/useRecordMovement";

const MOVEMENT_TYPES: { id: MovementType; label: string }[] = [
  { id: "receipt", label: "Receipt" },
  { id: "issue", label: "Issue" },
  { id: "return", label: "Return" },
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
  const { ready, state } = useInventory();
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
  const [supplierCode, setSupplierCode] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const offerPrefill = useRef<string | null>(null);
  const offerKey = `${type}|${materialId}|${supplierId}`;

  useEffect(() => {
    if (!ready || offerPrefill.current === offerKey) return;
    offerPrefill.current = offerKey;
    if (type !== "receipt" || supplierId === "none" || !materialId) {
      setSupplierCode("");
      setUnitPrice("");
      return;
    }
    const offer = cheapestSupplierOffer(state.supplierProducts, materialId, supplierId);
    setSupplierCode(offer?.supplierCode ?? "");
    setUnitPrice(offer ? formatOfferPriceInput(offer.priceExGst) : "");
  }, [materialId, offerKey, ready, state.supplierProducts, supplierId, type]);

  useEffect(() => {
    function onHardware(event: Event) {
      const code = (event as CustomEvent<string>).detail?.trim();
      if (!code) return;
      const matches = resolveScan(code, state.materials, state.supplierProducts);
      if (matches.length !== 1) return;
      event.preventDefault();
      applyScanned(matches[0].material.id);
      window.dispatchEvent(new CustomEvent("cz-scan-result", { detail: "ok" }));
    }
    window.addEventListener("cz-hardware-scan", onHardware, true);
    return () => window.removeEventListener("cz-hardware-scan", onHardware, true);
  }, [materialId, quantity, state.materials, state.supplierProducts]);

  function applyScanned(id: string) {
    if (id === materialId) {
      const current = Number(quantity);
      setQuantity(String(Number.isFinite(current) && current > 0 ? current + 1 : 1));
    } else {
      selectMaterial(id);
      setQuantity("1");
    }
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
    supplierId: type === "receipt" && supplierId !== "none" ? supplierId : "",
    supplierCode: type === "receipt" && supplierId !== "none" ? supplierCode : "",
    unitPrice: type === "receipt" && supplierId !== "none" ? unitPrice : "",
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
  const supplierNames = useMemo(
    () => supplierNamesByMaterial(state.supplierProducts, state.suppliers),
    [state.supplierProducts, state.suppliers],
  );
  const candidates = useMemo(() => {
    const q = materialQuery.trim().toLowerCase();
    return state.materials
      .filter((m) => m.active || m.id === materialId)
      .filter((m) =>
        textHasAllWords(
          [m.sku, m.czCode, m.nameEn, m.nameZh, specSearchText(m.specs), supplierCodes.get(m.id) ?? "", supplierNames.get(m.id) ?? ""].join(" "),
          q,
        ),
      )
      .slice(0, 12);
  }, [materialId, materialQuery, state.materials, supplierCodes, supplierNames]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (submitting) return;
    if (!validation.ok) {
      setSubmitError(errors.form ?? errors.recipient ?? errors.supplierCode ?? errors.unitPrice ?? null);
      return;
    }
    const result = await record(draft);
    if (!result) return;
    if (!result.ok) {
      setSubmitError(
        result.errors.form ??
          result.errors.quantity ??
          result.errors.jobNumber ??
          result.errors.recipient ??
          result.errors.supplierCode ??
          result.errors.unitPrice ??
          null,
      );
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
    <form onSubmit={handleSubmit} noValidate className="grid touch-pan-y gap-5 max-md:pb-28 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="rounded-2xl bg-white p-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] sm:p-5">
        <ScanSearchField
          id="material-search"
          clearOnScan
          value={materialQuery}
          onChange={setMaterialQuery}
          materials={state.materials}
          offers={state.supplierProducts}
          onScan={(found) => applyScanned(found.id)}
          ariaLabel="Scan or search a material"
          inputClassName="h-14 text-lg"
          testId="stock-scan-search"
        />
        {material && !materialQuery.trim() ? (
          <p className="mt-2 text-sm text-[#1c3144]" data-testid="selected-material">
            <span className="font-medium">{materialName(material)}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {joinMeta([material.sku, `${formatQty(onHand)} ${getUnit(material.unit).label} on hand`])}
            </span>
          </p>
        ) : null}
        {materialQuery.trim() ? (
          <ul
            className="mt-2 grid max-h-40 gap-1 overflow-auto rounded-lg border border-[#d5dee6] p-1 sm:max-h-56"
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
                      onClick={() => {
                        selectMaterial(candidate.id);
                        setMaterialQuery("");
                      }}
                      className={cn(
                        "flex w-full items-start justify-between gap-3 rounded-md px-2 py-2 text-left",
                        selected ? "bg-[#e7f2f6]" : "hover:bg-[#f4f7f9]",
                      )}
                      aria-pressed={selected}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{materialName(candidate)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {joinMeta([candidate.sku])}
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
        ) : null}
        {fieldError("materialId") ? <p className="mt-2 text-xs text-destructive">{fieldError("materialId")}</p> : null}
        <div className="mt-4 inline-flex h-11 items-center rounded-[10px] bg-[rgba(0,0,0,0.06)] p-0.5" role="radiogroup" aria-label="Movement type">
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
                  "h-10 min-w-11 rounded-[8px] px-3 text-[13px] font-medium",
                  checked ? "bg-white font-semibold text-[#1d1d1f] shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#1d1d1f]",
                )}
              >
                {option.label}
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
            label="Quantity"
            htmlFor="quantity"
            error={fieldError("quantity", quantity.trim().length > 0)}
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
              label={type === "return" ? "Job *" : "Job"}
              htmlFor="job-number"
              error={fieldError("jobNumber", jobNumber.trim().length > 0)}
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
              label="Returned by *"
              htmlFor="recipient"
              error={fieldError("recipient")}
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

          {type === "return" ? (
            <MobileDisclosure title="PO number (optional)" forceOpen={!!fieldError("reference")}>
              <FormField label="PO number (optional)" htmlFor="return-po" error={fieldError("reference")}>
                <Input
                  id="return-po"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="e.g. PO12345"
                  className="h-11"
                  autoComplete="off"
                  data-testid="return-po"
                />
              </FormField>
            </MobileDisclosure>
          ) : null}

          {type === "receipt" ? (
            <MobileDisclosure
              title="Reference and supplier"
              forceOpen={!!(fieldError("reference") || fieldError("supplierId") || fieldError("supplierCode") || fieldError("unitPrice"))}
            >
              <div className="grid gap-4">
                <FormField label="Reference (optional)" htmlFor="reference" error={fieldError("reference")}>
                  <Input
                    id="reference"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="e.g. DN-1102"
                    className="h-11"
                    autoComplete="off"
                  />
                </FormField>
                <FormField label="Supplier (optional)" htmlFor="movement-supplier" error={fieldError("supplierId")}>
                  <OptionSelect
                    id="movement-supplier"
                    label="Supplier"
                    value={supplierId}
                    onChange={setSupplierId}
                    options={[
                      { value: "none", label: state.suppliers.length === 0 ? "No suppliers yet" : "No supplier" },
                      ...state.suppliers.map((supplier) => {
                        const offer = cheapestSupplierOffer(state.supplierProducts, materialId, supplier.id);
                        const label = offer
                          ? `${supplier.name}${offer.supplierCode ? ` · ${offer.supplierCode}` : ""} · ${formatPricePair(offer.priceExGst)}`
                          : supplier.name;
                        return { value: supplier.id, label };
                      }),
                    ]}
                  />
                </FormField>
                {supplierId !== "none" ? (
                  <>
                    <FormField label="Supplier code (optional)" htmlFor="receipt-supplier-code" error={fieldError("supplierCode", supplierCode.trim().length > 0)}>
                      <Input
                        id="receipt-supplier-code"
                        value={supplierCode}
                        onChange={(event) => setSupplierCode(event.target.value)}
                        placeholder="Supplier's own code"
                        className="h-11"
                        autoComplete="off"
                        data-testid="receipt-supplier-code"
                      />
                    </FormField>
                    <FormField label="Unit price ex GST (optional)" htmlFor="receipt-unit-price" error={fieldError("unitPrice", unitPrice.trim().length > 0)}>
                      <Input
                        id="receipt-unit-price"
                        inputMode="decimal"
                        value={unitPrice}
                        onChange={(event) => setUnitPrice(event.target.value)}
                        placeholder="e.g. 8.50"
                        className="h-11 tabular-nums"
                        autoComplete="off"
                        data-testid="receipt-unit-price"
                      />
                    </FormField>
                  </>
                ) : null}
              </div>
            </MobileDisclosure>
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

          <MobileDisclosure title="Notes" forceOpen={!!fieldError("notes")}>
            <FormField label="Notes (optional)" htmlFor="notes" error={fieldError("notes")}>
              <Textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder=""
                className="min-h-20"
              />
            </FormField>
          </MobileDisclosure>
        </div>

        {fieldError("form") || submitError ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {fieldError("form") || submitError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:border-t max-md:border-[#e6eef4] max-md:bg-white max-md:px-4 max-md:py-3 md:max-lg:sticky md:max-lg:bottom-0 md:max-lg:z-10 md:max-lg:-mx-4 md:max-lg:border-t md:max-lg:border-[#e6eef4] md:max-lg:bg-white md:max-lg:px-4 md:max-lg:py-3 sm:flex-row sm:items-center">
          <Button type="submit" className="h-12 w-full rounded-full px-5 text-base sm:w-auto" disabled={submitting} data-testid="submit-movement">
            {submitting ? "Saving…" : submitLabel}
          </Button>
        </div>
      </div>

      {type === "return" && jobBalance ? (
        <p className="text-xs leading-5 text-[#3d4d5c] lg:hidden">
          Issued on this job {formatQty(jobBalance.issued)}, returned {formatQty(jobBalance.returned)}, returnable {formatQty(jobBalance.returnable)}.
        </p>
      ) : null}
      <MobileDisclosure title="Preview" desktopClassName="h-fit rounded-2xl bg-[#f4f9fc] p-4 text-[#2b2b2b] ring-1 ring-[#e3eef5] xl:sticky xl:top-28">
        <p className="text-xs font-medium tracking-wide text-[#5d7384]">Preview</p>
        {material ? (
          <div className="mt-3 space-y-3">
            <div>
              <span className="text-base font-semibold">{materialName(material)}</span>
              <p className="text-xs text-[#5d7384]">
                {joinMeta([material.sku])}
              </p>
            </div>
            <div data-testid="stock-preview">
              <p className="text-xs text-[#5d7384]">On hand</p>
              <p className="text-3xl font-semibold tabular-nums text-[#0071e3]">
                {formatQty(onHand)}
                <span className="ml-1 text-sm font-normal text-[#5d7384]">{getUnit(material.unit).label}</span>
              </p>
              <p className="text-xs text-[#5d7384]">Min {formatQty(material.minStock)}</p>
            </div>
            {type === "return" && jobBalance ? (
              <p className="text-xs leading-5 text-[#3d4d5c]">
                Issued on this job {formatQty(jobBalance.issued)}, returned {formatQty(jobBalance.returned)}, returnable {formatQty(jobBalance.returnable)}.
              </p>
            ) : null}
            {validation.ok ? (
              <p className="rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-[#d7e6f0]" role="status">
                {movementTypeLabel(type)} {formatQty(validation.value.quantity)} {getUnit(material.unit).label}
                <span className="mt-1 block tabular-nums text-[#0071e3]">
                  {formatQty(validation.value.before)} → {formatQty(validation.value.after)}
                </span>
              </p>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                {errors.quantity ||
                  errors.jobNumber ||
                  errors.materialId ||
                  errors.operator ||
                  errors.recipient ||
                  ""}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#5d7384]">—</p>
        )}
      </MobileDisclosure>
    </form>
  );
}
