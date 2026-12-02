import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Receipt } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { FormField, PageHeader } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supplierName, defaultOperatorName } from "@/lib/inventory/catalog";
import { createId } from "@/lib/inventory/inventory";
import {
  emptyPoReceiptDraft,
  packingSlipFileError,
  poReceiptHaystack,
  validatePoReceipt,
  type PoReceiptErrors,
} from "@/lib/inventory/poReceipts";
import { insertPoReceipt, packingSlipUrl, uploadPackingSlip } from "@/lib/inventory/remote";
import type { PoReceipt } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";

function sydneyToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
}

function formatDay(value: string): string {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${Number(day)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(month) - 1] ?? month} ${year}`;
}

function placeLine(row: PoReceipt): string {
  return [row.jobNumber, row.siteAddress].filter(Boolean).join(" · ");
}

export function ReceiptsPage() {
  const { state, reload } = useInventory();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [receivedOn, setReceivedOn] = useState("");
  const [formOpen, setFormOpen] = useState(params.get("receive") === "1");
  const [receiveSeen, setReceiveSeen] = useState(params.get("receive") === "1");
  const receive = params.get("receive") === "1";
  if (receive !== receiveSeen) {
    setReceiveSeen(receive);
    if (receive) setFormOpen(true);
  }
  const [draft, setDraft] = useState(() => emptyPoReceiptDraft(defaultOperatorName(state.employees) || state.lastOperator, sydneyToday()));
  const [errors, setErrors] = useState<PoReceiptErrors>({});
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.poReceipts
      .filter((row) => !supplierId || row.supplierId === supplierId)
      .filter((row) => !receivedOn || row.receivedOn === receivedOn)
      .filter((row) => !needle || poReceiptHaystack(row, supplierName(state.suppliers, row.supplierId)).includes(needle))
      .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.createdAt.localeCompare(a.createdAt) || a.poNumber.localeCompare(b.poNumber));
  }, [query, receivedOn, supplierId, state.poReceipts, state.suppliers]);

  const selectedId = params.get("id");
  const selectedPo = params.get("po");
  const detail = state.poReceipts.find((row) => (selectedId ? row.id === selectedId : selectedPo ? row.poNumber.toLowerCase() === selectedPo.toLowerCase() : false)) ?? null;

  useEffect(() => {
    const mode = detail ? "detail" : formOpen ? "form" : "list";
    const rail = document.querySelector(".fold-rail");
    let railNote = "norail";
    if (rail instanceof HTMLElement && getComputedStyle(rail).display !== "none") {
      const box = rail.getBoundingClientRect();
      const links = [...rail.querySelectorAll("a")];
      const clipped = links.filter((link) => {
        const item = link.getBoundingClientRect();
        return item.height < 8 || item.top < box.top - 1 || item.bottom > box.bottom + 1 || item.right > box.right + 1;
      }).length;
      railNote = `rail ${links.length} ${Math.round(rail.scrollHeight - rail.clientHeight)} ${clipped}`;
    }
    console.info(`CZ_PAGE receipts ${mode} ${detail ? 1 : rows.length} ${railNote}`);
  }, [detail, formOpen, rows.length]);

  function patch(next: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function choosePhoto(file: File | null) {
    setPhoto(file);
    setPhotoPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return file ? URL.createObjectURL(file) : "";
    });
    setErrors((current) => ({ ...current, photo: file ? packingSlipFileError(file) : undefined }));
  }

  async function saveReceipt() {
    const parsed = validatePoReceipt(draft);
    const photoError = photo ? packingSlipFileError(photo) : "";
    if (!parsed.ok || photoError) {
      setErrors(parsed.ok ? { photo: photoError } : { ...parsed.errors, photo: photoError || undefined });
      return;
    }
    setErrors({});
    setSaving(true);
    setFormError("");
    const id = createId();
    let photoPath = "";
    if (photo) {
      const uploaded = await uploadPackingSlip(id, photo);
      if (!uploaded.ok) {
        setSaving(false);
        setFormError(uploaded.error);
        return;
      }
      photoPath = uploaded.path;
    }
    const saved = await insertPoReceipt({ ...parsed.value, id, photoPath });
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    setFormOpen(false);
    setDraft(emptyPoReceiptDraft(draft.operator, sydneyToday()));
    choosePhoto(null);
    await reload();
    window.location.hash = `#/receipts?id=${encodeURIComponent(id)}`;
  }

  if (detail) {
    return <ReceiptDetail receipt={detail} supplier={supplierName(state.suppliers, detail.supplierId)} onBack={() => { window.location.hash = "#/receipts"; }} />;
  }

  return (
    <div data-testid="po-receipts">
      <PageHeader title="Receipts">
        Record that a purchase order arrived. Nothing is added to stock.
      </PageHeader>
      <div className="grid gap-3">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search PO, job, supplier, or address"
          aria-label="Search receipts"
          data-testid="receipt-search"
        />
        <div className="flex flex-wrap items-center gap-2">
          <OptionSelect
            label="Supplier"
            value={supplierId}
            onChange={setSupplierId}
            options={[{ value: "", label: "All suppliers" }, ...state.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
          />
          <Input
            type="date"
            value={receivedOn}
            onChange={(event) => setReceivedOn(event.target.value)}
            aria-label="Received on"
            className="h-11 w-auto bg-white"
            data-testid="receipt-date"
          />
          <Button type="button" className="ml-auto h-11" onClick={() => setFormOpen((open) => !open)} data-testid="receipt-record">
            {formOpen ? "Close" : "Record PO received"}
          </Button>
        </div>
        {formOpen ? (
          <form
            className="grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-[#e6eef4]"
            data-testid="receipt-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveReceipt();
            }}
          >
            <h2 className="text-base font-semibold text-[#1c1c1e]">Record PO received</h2>
            <FormField label="PO number" htmlFor="receipt-po" error={errors.poNumber}>
              <Input id="receipt-po" value={draft.poNumber} onChange={(event) => patch({ poNumber: event.target.value })} data-testid="receipt-po" />
            </FormField>
            <FormField label="Supplier (optional)">
              <OptionSelect
                label="Supplier"
                value={draft.supplierId}
                onChange={(next) => patch({ supplierId: next })}
                options={[{ value: "", label: "No supplier" }, ...state.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Job number (optional)" htmlFor="receipt-job" error={errors.jobNumber}>
                <Input id="receipt-job" value={draft.jobNumber} onChange={(event) => patch({ jobNumber: event.target.value })} placeholder="JB13037" data-testid="receipt-job" />
              </FormField>
              <FormField label="Site address (optional)" htmlFor="receipt-site" error={errors.siteAddress}>
                <Input id="receipt-site" value={draft.siteAddress} onChange={(event) => patch({ siteAddress: event.target.value })} data-testid="receipt-site" />
              </FormField>
            </div>
            <FormField label="Items (optional)" htmlFor="receipt-items" error={errors.items}>
              <Textarea id="receipt-items" value={draft.items} onChange={(event) => patch({ items: event.target.value })} className="min-h-24" placeholder="Packing slip lines" data-testid="receipt-items" />
            </FormField>
            <FormField label="Packing slip or invoice (optional)" htmlFor="receipt-slip" error={errors.slipNote}>
              <Textarea id="receipt-slip" value={draft.slipNote} onChange={(event) => patch({ slipNote: event.target.value })} placeholder="Doc or invoice number" />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Received" htmlFor="receipt-date-field" error={errors.receivedOn}>
                <Input id="receipt-date-field" type="date" value={draft.receivedOn} onChange={(event) => patch({ receivedOn: event.target.value })} />
              </FormField>
              <FormField label="Received by" error={errors.operator}>
                <EmployeeNameSelect id="receipt-operator" label="Received by" value={draft.operator} onChange={(operator) => patch({ operator })} employees={state.employees} />
              </FormField>
            </div>
            <FormField label="Packing slip photo (optional)" error={errors.photo}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                data-testid="receipt-photo"
                onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)}
              />
              {photoPreview ? <img src={photoPreview} alt="Packing slip preview" className="mt-2 max-h-40 rounded-xl object-contain" /> : null}
            </FormField>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <Button type="submit" className="h-12" disabled={saving} data-testid="receipt-save">
              {saving ? "Saving…" : "Save receipt"}
            </Button>
          </form>
        ) : null}
        {rows.length === 0 ? (
          <div className="rounded-2xl bg-white px-4 py-10 text-center ring-1 ring-[#e6eef4]">
            <Receipt className="mx-auto size-8 text-[#8aa0b0]" />
            <p className="mt-3 font-medium text-[#1c1c1e]">{query.trim() || supplierId || receivedOn ? "Nothing matches" : "No purchase orders received yet"}</p>
          </div>
        ) : (
          <ul className="log-board">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="flex w-full items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-[#e6eef4]"
                  data-testid="receipt-row"
                  data-po={row.poNumber}
                  onClick={() => {
                    window.location.hash = `#/receipts?id=${encodeURIComponent(row.id)}`;
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold leading-snug text-[#1c1c1e]">{row.poNumber}</span>
                    <span className="mt-1 block text-sm leading-5 break-words text-[#1c1c1e]" data-testid="receipt-supplier">
                      {row.supplierId ? supplierName(state.suppliers, row.supplierId) : "No supplier"}
                    </span>
                    {placeLine(row) ? <span className="mt-1 block text-sm leading-5 text-[#3d4d5c]">{placeLine(row)}</span> : null}
                    {row.items ? <span className="mt-1 block text-sm leading-5 whitespace-pre-line text-[#3d4d5c]">{row.items}</span> : null}
                    {row.slipNote ? <span className="mt-1 block text-sm leading-5 text-[#3d4d5c]">{row.slipNote}</span> : null}
                    <span className="mt-1 block text-sm text-muted-foreground">Received {formatDay(row.receivedOn)} · {row.operator}</span>
                  </span>
                  <ChevronRight className="mt-1 size-5 shrink-0 text-[#8aa0b0]" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ReceiptDetail({ receipt, supplier, onBack }: { receipt: PoReceipt; supplier: string; onBack: () => void }) {
  const photo = packingSlipUrl(receipt.photoPath);
  return (
    <div data-testid="receipt-detail" className="grid gap-3">
      <button type="button" className="w-fit text-sm font-medium text-[#12609e]" onClick={onBack}>
        All receipts
      </button>
      <article className="rounded-2xl bg-white p-4 ring-1 ring-[#e6eef4]">
        <h1 className="text-[28px] leading-none font-bold tracking-tight text-[#1c1c1e]">{receipt.poNumber}</h1>
        <p className="mt-3 text-sm leading-5 text-[#1c1c1e]">{receipt.supplierId ? supplier : "No supplier"}</p>
        {placeLine(receipt) ? <p className="mt-1 text-sm leading-5 text-[#3d4d5c]">{placeLine(receipt)}</p> : null}
        <p className="mt-1 text-sm text-muted-foreground">Received {formatDay(receipt.receivedOn)} · {receipt.operator}</p>
        {receipt.items ? (
          <section className="mt-4">
            <h2 className="text-xs font-semibold tracking-wide text-[#8e8e93] uppercase">Items</h2>
            <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[#1c1c1e]">{receipt.items}</p>
          </section>
        ) : null}
        {receipt.slipNote ? (
          <section className="mt-4">
            <h2 className="text-xs font-semibold tracking-wide text-[#8e8e93] uppercase">Packing slip</h2>
            <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[#1c1c1e]">{receipt.slipNote}</p>
          </section>
        ) : null}
        {photo ? (
          <img src={photo} alt={`Packing slip for ${receipt.poNumber}`} className="mt-4 max-h-80 w-full rounded-xl object-contain" data-testid="receipt-photo-view" />
        ) : null}
      </article>
    </div>
  );
}
