import { useEffect, useMemo, useRef, useState } from "react";
import { Package } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { FormField, PageHeader } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supplierName, defaultOperatorName } from "@/lib/inventory/catalog";
import {
  customReceiptHaystack,
  emptyCustomReceiptDraft,
  validateCustomIssue,
  validateCustomReceipt,
  type CustomIssueErrors,
  type CustomReceiptErrors,
} from "@/lib/inventory/customReceipts";
import { createId, formatQty } from "@/lib/inventory/inventory";
import { insertCustomReceipt, issueCustomReceipt } from "@/lib/inventory/remote";
import type { CustomReceipt } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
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

export function CustomItemsPage() {
  const { state, reload } = useInventory();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [showIssued, setShowIssued] = useState(false);
  const receive = params.get("receive") === "1";
  const [formOpen, setFormOpen] = useState(receive);
  const [receiveSeen, setReceiveSeen] = useState(receive);
  if (receive !== receiveSeen) {
    setReceiveSeen(receive);
    if (receive) setFormOpen(true);
  }
  const [draft, setDraft] = useState(() => emptyCustomReceiptDraft(defaultOperatorName(state.employees) || state.lastOperator, sydneyToday()));
  const [errors, setErrors] = useState<CustomReceiptErrors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [issuing, setIssuing] = useState<CustomReceipt | null>(null);
  const issueRequested = params.get("issue") === "1";
  const openedIssue = useRef(false);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.customReceipts
      .filter((row) => (showIssued ? true : row.status === "in_warehouse"))
      .filter((row) => !needle || customReceiptHaystack(row, supplierName(state.suppliers, row.supplierId)).includes(needle))
      .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || a.poNumber.localeCompare(b.poNumber));
  }, [query, showIssued, state.customReceipts, state.suppliers]);

  const inWarehouse = state.customReceipts.filter((row) => row.status === "in_warehouse").length;

  useEffect(() => {
    if (!issueRequested || openedIssue.current) return;
    const row = state.customReceipts.find((item) => item.status === "in_warehouse");
    if (!row) return;
    openedIssue.current = true;
    setIssuing(row);
  }, [issueRequested, state.customReceipts]);

  useEffect(() => {
    const mode = issuing ? "issue" : formOpen ? "form" : "list";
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
    console.info(`CZ_PAGE custom ${mode} ${rows.length} ${railNote}`);
  }, [formOpen, issuing, rows.length]);

  function patch(next: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function saveReceipt() {
    const parsed = validateCustomReceipt(draft);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    setFormError("");
    const saved = await insertCustomReceipt({ ...parsed.value, id: createId() });
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    setFormOpen(false);
    setDraft(emptyCustomReceiptDraft(draft.operator, sydneyToday()));
    await reload();
  }

  return (
    <div data-testid="custom-items">
      <PageHeader title="Custom items">
        Custom-made pieces stay out of the product list. A PO number is required.
      </PageHeader>
      <div className="grid gap-3">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search PO, job, supplier, or description"
          aria-label="Search custom items"
          data-testid="custom-search"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={cn("oui-chip", !showIssued && "oui-chip-on")} onClick={() => setShowIssued(false)}>
            In warehouse · {inWarehouse}
          </button>
          <button type="button" className={cn("oui-chip", showIssued && "oui-chip-on")} onClick={() => setShowIssued(true)}>
            Include issued
          </button>
          <Button type="button" className="ml-auto h-11" onClick={() => setFormOpen((open) => !open)} data-testid="custom-receive">
            {formOpen ? "Close" : "Record receipt"}
          </Button>
        </div>
        {formOpen ? (
          <form
            className="grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-[#e6eef4]"
            data-testid="custom-receipt-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveReceipt();
            }}
          >
            <h2 className="text-base font-semibold text-[#1c1c1e]">Receive a custom item</h2>
            <FormField label="PO number" htmlFor="custom-po" error={errors.poNumber}>
              <Input id="custom-po" value={draft.poNumber} onChange={(event) => patch({ poNumber: event.target.value })} data-testid="custom-po" />
            </FormField>
            <FormField label="Supplier" error={errors.supplierId}>
              <OptionSelect
                label="Supplier"
                value={draft.supplierId}
                onChange={(supplierId) => patch({ supplierId })}
                options={state.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
              />
            </FormField>
            <FormField label="Job or site (optional)" htmlFor="custom-job" error={errors.jobText}>
              <Input id="custom-job" value={draft.jobText} onChange={(event) => patch({ jobText: event.target.value })} placeholder="JB number or site address" />
            </FormField>
            <FormField label="Description" htmlFor="custom-description" error={errors.description}>
              <Textarea id="custom-description" value={draft.description} onChange={(event) => patch({ description: event.target.value })} className="min-h-20" data-testid="custom-description" />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Quantity" htmlFor="custom-qty" error={errors.quantity}>
                <Input id="custom-qty" inputMode="decimal" value={draft.quantity} onChange={(event) => patch({ quantity: event.target.value })} />
              </FormField>
              <FormField label="Received" htmlFor="custom-date" error={errors.receivedOn}>
                <Input id="custom-date" type="date" value={draft.receivedOn} onChange={(event) => patch({ receivedOn: event.target.value })} />
              </FormField>
            </div>
            <FormField label="Received by" error={errors.operator}>
              <EmployeeNameSelect id="custom-operator" label="Received by" value={draft.operator} onChange={(operator) => patch({ operator })} employees={state.employees} />
            </FormField>
            <FormField label="Location (optional)" htmlFor="custom-location" error={errors.location}>
              <Input id="custom-location" value={draft.location} onChange={(event) => patch({ location: event.target.value })} />
            </FormField>
            <FormField label="Note (optional)" htmlFor="custom-note" error={errors.note}>
              <Textarea id="custom-note" value={draft.note} onChange={(event) => patch({ note: event.target.value })} />
            </FormField>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
            <Button type="submit" className="h-12" disabled={saving} data-testid="custom-save">
              {saving ? "Saving…" : "Save receipt"}
            </Button>
          </form>
        ) : null}
        {rows.length === 0 ? (
          <div className="rounded-2xl bg-white px-4 py-10 text-center ring-1 ring-[#e6eef4]">
            <Package className="mx-auto size-8 text-[#8aa0b0]" />
            <p className="mt-3 font-medium text-[#1c1c1e]">{query.trim() ? "Nothing matches" : "No custom items in the warehouse"}</p>
          </div>
        ) : (
          <ul className="custom-board">
            {rows.map((row) => (
              <li key={row.id} className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-[#e6eef4]" data-testid="custom-row" data-po={row.poNumber}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-[17px] font-semibold leading-snug text-[#1c1c1e]">{row.description}</h2>
                  <span className={cn("oui-chip shrink-0", row.status === "in_warehouse" && "oui-chip-on")}>
                    {row.status === "in_warehouse" ? "In warehouse" : "Issued"}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-5 text-[#3d4d5c]">
                  <span className="font-semibold text-[#1c1c1e]">{row.poNumber}</span>
                  {" · "}
                  {formatQty(row.quantity)}
                </p>
                <p className="mt-1 text-sm leading-5 break-words text-[#1c1c1e]" data-testid="custom-supplier">
                  {supplierName(state.suppliers, row.supplierId)}
                </p>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  {[row.jobText, row.location, `Received ${formatDay(row.receivedOn)} · ${row.operator}`].filter(Boolean).join(" · ")}
                </p>
                {row.status === "issued" ? (
                  <p className="mt-3 text-sm text-[#1c3144]">
                    Issued {formatDay(row.issuedOn)} to {row.issuedJob} · {row.issuedTo}
                  </p>
                ) : (
                  <button type="button" className="oui-tonal mt-3" onClick={() => setIssuing(row)} data-testid="custom-issue">
                    Issue to job
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {issuing ? (
        <IssueDialog
          receipt={issuing}
          employees={state.employees}
          onClose={() => setIssuing(null)}
          onSaved={async () => {
            setIssuing(null);
            await reload();
          }}
        />
      ) : null}
    </div>
  );
}

function IssueDialog({
  receipt,
  employees,
  onClose,
  onSaved,
}: {
  receipt: CustomReceipt;
  employees: { id: string; name: string; active: boolean; sortOrder: number; createdAt: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [issuedJob, setIssuedJob] = useState(receipt.jobText);
  const [issuedTo, setIssuedTo] = useState("");
  const [issuedOn, setIssuedOn] = useState(sydneyToday());
  const [note, setNote] = useState(receipt.note);
  const [errors, setErrors] = useState<CustomIssueErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const parsed = validateCustomIssue({ issuedJob, issuedTo, issuedOn, note });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setSaving(true);
    const saved = await issueCustomReceipt(receipt.id, parsed.value);
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    await onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="custom-issue-dialog">
        <DialogHeader>
          <DialogTitle>Issue to job</DialogTitle>
          <DialogDescription>{receipt.poNumber} · {receipt.description}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormField label="Job or site" htmlFor="issue-job" error={errors.issuedJob}>
            <Input id="issue-job" value={issuedJob} onChange={(event) => setIssuedJob(event.target.value)} data-testid="custom-issue-job" />
          </FormField>
          <FormField label="Taken by" error={errors.issuedTo}>
            <EmployeeNameSelect id="issue-taker" label="Taken by" value={issuedTo} onChange={setIssuedTo} employees={employees} />
          </FormField>
          <FormField label="Date" htmlFor="issue-date" error={errors.issuedOn}>
            <Input id="issue-date" type="date" value={issuedOn} onChange={(event) => setIssuedOn(event.target.value)} />
          </FormField>
          <FormField label="Note" htmlFor="issue-note" error={errors.note}>
            <Textarea id="issue-note" value={note} onChange={(event) => setNote(event.target.value)} />
          </FormField>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <Button type="submit" className="h-12" disabled={saving} data-testid="custom-issue-save">
            {saving ? "Saving…" : "Issue to job"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
