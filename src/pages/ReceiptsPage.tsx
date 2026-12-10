import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { InitialsAvatar, OrdererBadge } from "@/components/InitialsAvatar";
import { EmptyState, FormField, PageHeader } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { StickySearch } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { receiptAvatar, showOrdererBadge, tidyName } from "@/lib/avatars";
import { formatShortSydneyDate } from "@/lib/format";
import { supplierName, defaultOperatorName } from "@/lib/inventory/catalog";
import { createId } from "@/lib/inventory/inventory";
import {
  draftFromPoReceipt,
  emptyPoReceiptDraft,
  packingSlipFileError,
  poReceiptHaystack,
  validatePoReceipt,
  type PoReceiptErrors,
} from "@/lib/inventory/poReceipts";
import { insertPoReceipt, packingSlipUrl, updatePoReceipt, uploadPackingSlip } from "@/lib/inventory/remote";
import type { PoReceipt } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

function sydneyToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
}

function isoToAu(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function auToIso(value: string): string {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) return "";
  return iso;
}

function useWideScreen(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return wide;
}

export function ReceiptsPage({ embedded = false }: { embedded?: boolean }) {
  const { state, reload } = useInventory();
  const { locations } = useLocations();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const wide = useWideScreen();
  const [formOpen, setFormOpen] = useState(params.get("receive") === "1");
  const [receiveSeen, setReceiveSeen] = useState(params.get("receive") === "1");
  const [draft, setDraft] = useState(() => emptyPoReceiptDraft(defaultOperatorName(state.employees) || state.lastOperator, sydneyToday()));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<PoReceiptErrors>({});
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const receive = params.get("receive") === "1";
  if (receive !== receiveSeen) {
    setReceiveSeen(receive);
    if (receive) {
      setEditingId(null);
      setDraft(emptyPoReceiptDraft(defaultOperatorName(state.employees) || state.lastOperator, sydneyToday()));
      setFormOpen(true);
    }
  }
  const locationCodes = useMemo(() => {
    const codes = locations.map((location) => location.code).filter((code) => code.trim());
    return [...new Set(codes)].sort((a, b) => a.localeCompare(b, "en"));
  }, [locations]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.poReceipts
      .filter((row) => !supplierId || row.supplierId === supplierId)
      .filter((row) => !fromDate || row.receivedOn >= fromDate)
      .filter((row) => !toDate || row.receivedOn <= toDate)
      .filter((row) => !needle || poReceiptHaystack(row, supplierName(state.suppliers, row.supplierId)).includes(needle))
      .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.createdAt.localeCompare(a.createdAt) || a.poNumber.localeCompare(b.poNumber));
  }, [fromDate, query, supplierId, toDate, state.poReceipts, state.suppliers]);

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

  useEffect(() => {
    if (!formOpen) return;
    const timer = window.setTimeout(() => document.getElementById("receipt-po")?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [formOpen]);

  function patch(next: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function openCreate() {
    setEditingId(null);
    setDraft(emptyPoReceiptDraft(defaultOperatorName(state.employees) || state.lastOperator, sydneyToday()));
    setErrors({});
    setFormError("");
    choosePhoto(null);
    setFormOpen(true);
  }

  function openEdit(receipt: PoReceipt) {
    setEditingId(receipt.id);
    setDraft(draftFromPoReceipt(receipt));
    setErrors({});
    setFormError("");
    choosePhoto(null);
    setFormOpen(true);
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
    const existing = editingId ? state.poReceipts.find((row) => row.id === editingId) : null;
    const id = editingId ?? createId();
    let photoPath = existing?.photoPath ?? "";
    if (photo) {
      const uploaded = await uploadPackingSlip(id, photo);
      if (!uploaded.ok) {
        setSaving(false);
        setFormError(uploaded.error);
        return;
      }
      photoPath = uploaded.path;
    }
    const saved = editingId
      ? await updatePoReceipt({ ...parsed.value, id, photoPath })
      : await insertPoReceipt({ ...parsed.value, id, photoPath });
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    setEditingId(null);
    setFormOpen(false);
    setDraft(emptyPoReceiptDraft(draft.operator, sydneyToday()));
    choosePhoto(null);
    await reload();
    window.location.hash = `#/orders?tab=receipts&id=${encodeURIComponent(id)}`;
  }

  const formSheet = (
    <Sheet
      open={formOpen}
      onOpenChange={(open) => {
        setFormOpen(open);
        if (!open) setEditingId(null);
      }}
    >
      <SheetContent
        side={wide ? "right" : "bottom"}
        className={wide ? "w-[min(32rem,100%)] max-w-none sm:max-w-none" : "rounded-t-3xl"}
      >
        <SheetHeader>
          <SheetTitle>{editingId ? "Edit receipt" : "Record PO received"}</SheetTitle>
          <SheetDescription>Nothing is added to stock.</SheetDescription>
        </SheetHeader>
        <form
          className="receipt-form grid gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          data-testid="receipt-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveReceipt();
          }}
        >
          <FormField label="PO number *" htmlFor="receipt-po" error={errors.poNumber}>
            <Input id="receipt-po" value={draft.poNumber} onChange={(event) => patch({ poNumber: event.target.value })} placeholder="e.g. PO12345" aria-required autoFocus data-testid="receipt-po" />
          </FormField>
          <FormField label="Supplier (optional)">
            <OptionSelect
              label="Supplier"
              value={draft.supplierId}
              onChange={(next) => patch({ supplierId: next })}
              options={[{ value: "", label: "No supplier" }, ...state.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
            />
          </FormField>
          <FormField label="Job ID *" htmlFor="receipt-job" error={errors.jobNumber}>
            <Input id="receipt-job" value={draft.jobNumber} onChange={(event) => patch({ jobNumber: event.target.value })} placeholder="e.g. JB12345" aria-required data-testid="receipt-job" />
          </FormField>
          <FormField label="Ordered by *" error={errors.orderedBy}>
            <EmployeeNameSelect id="receipt-ordered" label="Ordered by" value={draft.orderedBy} onChange={(orderedBy) => patch({ orderedBy })} employees={state.employees} placeholder="Who placed the order" />
          </FormField>
          <FormField label="Site address (optional)" htmlFor="receipt-site" error={errors.siteAddress}>
            <Input id="receipt-site" value={draft.siteAddress} onChange={(event) => patch({ siteAddress: event.target.value })} placeholder="e.g. 33 King St" data-testid="receipt-site" />
          </FormField>
          <FormField label="Items (optional)" htmlFor="receipt-items" error={errors.items}>
            <Textarea id="receipt-items" value={draft.items} onChange={(event) => patch({ items: event.target.value })} className="min-h-24" placeholder="Packing slip lines" data-testid="receipt-items" />
          </FormField>
          <FormField label="Packing slip or invoice (optional)" htmlFor="receipt-slip" error={errors.slipNote}>
            <Textarea id="receipt-slip" value={draft.slipNote} onChange={(event) => patch({ slipNote: event.target.value })} placeholder="e.g. Doc 10985" data-testid="receipt-slip" />
          </FormField>
          <FormField label="Location (optional)" htmlFor="receipt-location" error={errors.location}>
            <Input
              id="receipt-location"
              value={draft.location}
              onChange={(event) => patch({ location: event.target.value })}
              placeholder="e.g. L1-3/L2-3"
              list="receipt-location-options"
              autoComplete="off"
              data-testid="receipt-location"
            />
            <datalist id="receipt-location-options">
              {locationCodes.map((code) => (
                <option key={code} value={code} />
              ))}
            </datalist>
          </FormField>
          <AuDateField label="Received" value={draft.receivedOn} onChange={(receivedOn) => patch({ receivedOn })} testId="receipt-received" error={errors.receivedOn} />
          <FormField label="Received by" error={errors.operator}>
            <EmployeeNameSelect id="receipt-operator" label="Received by" value={draft.operator} onChange={(operator) => patch({ operator })} employees={state.employees} />
          </FormField>
          <FormField label="Packing slip photo (optional)" error={errors.photo}>
            <div className="flex flex-wrap items-center gap-3">
              <label className="oui-tonal cursor-pointer">
                {photo ? "Change photo" : "Choose photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  data-testid="receipt-photo"
                  className="sr-only"
                  onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)}
                />
              </label>
              <span className="text-sm text-[#8e8e93]">{photo ? photo.name : "No photo"}</span>
            </div>
            {photoPreview ? <img src={photoPreview} alt="Packing slip preview" className="mt-3 max-h-40 rounded-2xl bg-[#f3f6f8] object-contain" /> : null}
          </FormField>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="outline" className="h-12 flex-1 bg-white" onClick={() => setFormOpen(false)} data-testid="receipt-cancel">
              Cancel
            </Button>
            <Button type="submit" className="h-12 flex-1" disabled={saving} data-testid="receipt-save">
              {saving ? "Saving…" : "Save receipt"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );

  if (detail) {
    return (
      <>
        <ReceiptDetail
          receipt={detail}
          supplier={supplierName(state.suppliers, detail.supplierId)}
          onBack={() => { window.location.hash = "#/orders?tab=receipts"; }}
          onEdit={() => openEdit(detail)}
        />
        {formSheet}
      </>
    );
  }

  return (
    <div data-testid="po-receipts">
      {embedded ? null : (
        <PageHeader title="Receipts History (For Orders)">
          Goods we ordered have arrived. Nothing is added to stock.
        </PageHeader>
      )}
      <StickySearch
        filtersActive={!!supplierId || !!fromDate || !!toDate}
        search={
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search PO, job, supplier, or address"
              aria-label="Search receipts"
              data-testid="receipt-search"
              className="history-field h-12 w-full min-w-0"
            />
            <Button type="button" className="h-12 rounded-2xl px-4" onClick={openCreate} data-testid="receipt-record">
              Record PO received
            </Button>
          </div>
        }
        filters={() => (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <OptionSelect
                label="Supplier"
                value={supplierId}
                onChange={setSupplierId}
                options={[{ value: "", label: "All suppliers" }, ...state.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
              />
            </div>
            <AuDateField label="From" value={fromDate} onChange={setFromDate} testId="receipt-from" />
            <AuDateField label="To" value={toDate} onChange={setToDate} testId="receipt-to" />
          </div>
        )}
      />
      <div className="grid gap-3">
        {formSheet}
        {rows.length === 0 ? (
          <EmptyState title={query.trim() || supplierId || fromDate || toDate ? "Nothing matches" : "No purchase orders received yet"} />
        ) : (
          <div className="grid gap-3">
            {rows.map((row) => {
              const supplier = row.supplierId ? tidyName(supplierName(state.suppliers, row.supplierId)) : "";
              const orderer = tidyName(row.orderedBy);
              const avatar = receiptAvatar(supplier, orderer);
              const job = tidyName(row.jobNumber);
              const address = tidyName(row.siteAddress);
              const date = formatShortSydneyDate(row.receivedOn);
              return (
                <button
                  key={row.id}
                  type="button"
                  className="receipt-card flex w-full items-start gap-3 rounded-[22px] bg-white px-4 py-3.5 text-left shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]"
                  data-testid="receipt-row"
                  data-po={row.poNumber}
                  onClick={() => {
                    window.location.hash = `#/orders?tab=receipts&id=${encodeURIComponent(row.id)}`;
                  }}
                >
                  <span className="relative mt-0.5 shrink-0">
                    {avatar ? (
                      <InitialsAvatar name={avatar.name} initials={avatar.initials} testId="receipt-avatar" />
                    ) : (
                      <span className="initials-placeholder grid size-11 place-items-center rounded-2xl text-base font-semibold" aria-label="No supplier" data-testid="receipt-avatar">
                        –
                      </span>
                    )}
                    {showOrdererBadge(supplier, orderer) ? <OrdererBadge name={orderer} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-tight font-semibold tracking-tight text-[#1c1c1e]">{row.poNumber}</span>
                    {supplier ? <span className="mt-1 block text-[15px] font-medium text-[#1c1c1e]" data-testid="receipt-supplier">{supplier}</span> : null}
                    {job ? <span className="mt-1 block text-sm leading-5 text-[#636366]">Job {job}</span> : null}
                    {address ? <span className="mt-1 block text-sm leading-5 text-[#636366]">{address}</span> : null}
                    {orderer ? <span className="mt-1 block text-sm leading-5 text-[#636366]">Ordered by {orderer}</span> : null}
                    <span className="order-status order-status-received mt-2" data-testid="receipt-status">Received</span>
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-1 pl-3">
                    <span className="text-sm font-medium whitespace-nowrap text-[#636366]" data-testid="receipt-date" title={isoToAu(row.receivedOn)}>
                      {date}
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-[#8e8e93]" aria-hidden />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AuDateField({
  label,
  value,
  onChange,
  testId,
  error,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  testId: string;
  error?: string;
}) {
  const [text, setText] = useState(isoToAu(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(isoToAu(value));
  }
  return (
    <FormField label={label} htmlFor={testId} error={error}>
      <Input
        id={testId}
        value={text}
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        aria-label={label}
        data-testid={testId}
        className="receipt-field"
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next.trim() === "") onChange("");
          else {
            const iso = auToIso(next);
            if (iso) onChange(iso);
          }
        }}
      />
    </FormField>
  );
}

function ReceiptDetail({ receipt, supplier, onBack, onEdit }: { receipt: PoReceipt; supplier: string; onBack: () => void; onEdit: () => void }) {
  const photo = packingSlipUrl(receipt.photoPath);
  return (
    <div data-testid="receipt-detail" className="mx-auto grid w-full max-w-2xl gap-4">
      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" className="h-11 w-fit rounded-full bg-white px-3" onClick={onBack}>
          Receipts
        </Button>
        <Button type="button" variant="outline" className="h-11 w-fit rounded-full bg-white px-4" onClick={onEdit} data-testid="receipt-edit">
          Edit
        </Button>
      </div>
      <article className="receipt-card rounded-[28px] bg-white p-5 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-[28px] leading-none font-bold tracking-tight text-[#1c1c1e]">{receipt.poNumber}</h1>
          <p className="text-sm font-medium text-[#636366]">Received {isoToAu(receipt.receivedOn)}</p>
        </div>
        <p className="mt-4 text-[17px] font-semibold text-[#1c1c1e]">{receipt.supplierId ? supplier : "No supplier"}</p>
        {receipt.jobNumber ? <p className="mt-2 text-[15px] font-semibold text-[#1c1c1e]">Job {receipt.jobNumber}</p> : null}
        {receipt.orderedBy ? <p className="mt-1 text-[15px] text-[#1c1c1e]">Ordered by {receipt.orderedBy}</p> : null}
        {receipt.siteAddress ? <p className="mt-1 text-[15px] text-[#1c1c1e]">Site {receipt.siteAddress}</p> : null}
        <p className="mt-2 text-sm text-[#636366]">Recorded by {receipt.operator}</p>
        {receipt.items ? (
          <section className="mt-4">
            <h2 className="text-xs font-semibold tracking-wide text-[#8e8e93] uppercase">Items</h2>
            <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[#1c1c1e]">{receipt.items}</p>
          </section>
        ) : null}
        {receipt.slipNote ? (
          <section className="mt-4" data-testid="receipt-slip-section">
            <h2 className="text-xs font-semibold tracking-wide text-[#8e8e93] uppercase">Packing slip</h2>
            <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[#1c1c1e]">{receipt.slipNote}</p>
          </section>
        ) : null}
        {receipt.location ? (
          <section className="mt-4" data-testid="receipt-location-section">
            <h2 className="text-xs font-semibold tracking-wide text-[#8e8e93] uppercase">Location</h2>
            <p className="mt-1 text-sm leading-6 whitespace-pre-line text-[#1c1c1e]">{receipt.location}</p>
          </section>
        ) : null}
        {photo ? (
          <img src={photo} alt={`Packing slip for ${receipt.poNumber}`} className="mt-4 max-h-80 w-full rounded-xl object-contain" data-testid="receipt-photo-view" />
        ) : null}
      </article>
    </div>
  );
}
