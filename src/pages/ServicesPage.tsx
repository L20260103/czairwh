import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LifeBuoy, Plus, Trash2 } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { EmptyState, FormField, PageHeader } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { StickySearch } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { defaultOperatorName } from "@/lib/inventory/catalog";
import {
  SERVICE_MANUFACTURERS,
  emptyLine,
  emptyServiceDraft,
  isoToAu,
  melbourneToday,
  partsSummary,
  validateServiceDraft,
  type ServicePartDraft,
  type ServicePartErrors,
  type ServicePartReceipt,
} from "@/lib/inventory/serviceParts";
import { listServiceReceipts, saveServiceReceipt } from "@/lib/inventory/servicePartsRemote";
import type { Employee } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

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

export function ServicesPage() {
  const { state } = useInventory();
  const params = useSearchParams();
  const wide = useWideScreen();
  const [receipts, setReceipts] = useState<ServicePartReceipt[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServicePartReceipt | null>(null);

  async function reload() {
    const loaded = await listServiceReceipts();
    if (!loaded.ok) {
      setError(loaded.error);
      return;
    }
    setError("");
    setReceipts(loaded.receipts);
  }

  useEffect(() => {
    void reload();
  }, []);

  const manufacturers = useMemo(() => {
    const names = new Set<string>(SERVICE_MANUFACTURERS);
    for (const receipt of receipts) if (receipt.manufacturer) names.add(receipt.manufacturer);
    return [...names];
  }, [receipts]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return receipts.filter((receipt) => {
      if (manufacturer && receipt.manufacturer !== manufacturer) return false;
      if (!needle) return true;
      const haystack = [receipt.poNumber, receipt.manufacturer, receipt.job, ...receipt.lines.flatMap((line) => [line.partName, line.partNumber])].join(" ").toLowerCase();
      return haystack.includes(needle);
    });
  }, [manufacturer, query, receipts]);

  const selected = receipts.find((receipt) => receipt.id === params.get("id")) ?? null;

  if (selected) {
    return (
      <div data-testid="service-detail">
        <button type="button" className="mb-3 text-sm font-semibold text-[#12609e]" onClick={() => { window.location.hash = "#/services"; }}>
          All services
        </button>
        <PageHeader title={selected.poNumber}>{selected.manufacturer}</PageHeader>
        <p className="text-sm text-[#3d4d5c]">{[isoToAu(selected.receivedAt), selected.job, selected.receivedBy].filter(Boolean).join(" · ")}</p>
        {selected.notes ? <p className="mt-2 whitespace-pre-wrap text-sm">{selected.notes}</p> : null}
        <ul className="mt-4">
          {selected.lines.map((line) => (
            <li key={line.id} className="oui-common" data-testid="service-part">
              <span className="oui-common-name min-w-0">
                <span className="oui-name-2">{line.partName}</span>
                {line.partNumber ? <span className="oui-last block">{line.partNumber}</span> : null}
              </span>
              <span className="oui-last shrink-0 tabular-nums">{line.qty}</span>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" className="mt-4 h-11 bg-white" onClick={() => { setEditing(selected); setFormOpen(true); }}>
          Edit
        </Button>
        <ServiceForm
          open={formOpen}
          wide={wide}
          receipt={editing}
          employees={state.employees}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await reload();
          }}
        />
      </div>
    );
  }

  return (
    <div data-testid="service-parts">
      <PageHeader title="Services">Spare parts from manufacturers. Nothing is added to stock.</PageHeader>
      <StickySearch
        search={
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search PO or part number" aria-label="Search service parts" data-testid="service-search" className="h-11 w-full min-w-0" />
            <Button type="button" className="h-11" onClick={() => { setEditing(null); setFormOpen(true); }} data-testid="service-new">
              Add delivery
            </Button>
          </div>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className={cn("oui-chip", manufacturer === "" && "oui-chip-on")} onClick={() => setManufacturer("")}>All</button>
        {manufacturers.map((name) => (
          <button key={name} type="button" className={cn("oui-chip", manufacturer === name && "oui-chip-on")} onClick={() => setManufacturer(name)} data-testid={`service-filter-${name}`}>
            {name}
          </button>
        ))}
      </div>
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      {rows.length === 0 ? (
        <EmptyState title={query.trim() || manufacturer ? "Nothing matches" : "No service parts received yet"} />
      ) : (
        <div>
          {rows.map((receipt) => (
            <button
              key={receipt.id}
              type="button"
              className="oui-common"
              data-testid="service-row"
              data-po={receipt.poNumber}
              onClick={() => { window.location.hash = `#/services?id=${encodeURIComponent(receipt.id)}`; }}
            >
              <span className="oui-move-icon" aria-hidden><LifeBuoy className="size-4" strokeWidth={1.75} /></span>
              <span className="oui-common-name min-w-0">
                <span className="oui-name-2">{receipt.poNumber}</span>
                <span className="oui-last block whitespace-normal">{[receipt.manufacturer, receipt.job, partsSummary(receipt.lines.length)].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="oui-last shrink-0 whitespace-nowrap tabular-nums">{isoToAu(receipt.receivedAt)}</span>
              <ChevronRight className="size-4 shrink-0 text-[#8e8e93]" aria-hidden />
            </button>
          ))}
        </div>
      )}
      <ServiceForm
        open={formOpen}
        wide={wide}
        receipt={editing}
        employees={state.employees}
        onClose={() => setFormOpen(false)}
        onSaved={async () => {
          setFormOpen(false);
          await reload();
        }}
      />
    </div>
  );
}

function ServiceForm({
  open,
  wide,
  receipt,
  employees,
  onClose,
  onSaved,
}: {
  open: boolean;
  wide: boolean;
  receipt: ServicePartReceipt | null;
  employees: Employee[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<ServicePartDraft>(() => emptyServiceDraft(isoToAu(melbourneToday())));
  const [errors, setErrors] = useState<ServicePartErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const operator = defaultOperatorName(employees);

  useEffect(() => {
    if (!open) return;
    if (!receipt) {
      const next = emptyServiceDraft(isoToAu(melbourneToday()));
      next.receivedBy = operator;
      setDraft(next);
    } else {
      const known = (SERVICE_MANUFACTURERS as readonly string[]).includes(receipt.manufacturer);
      setDraft({
        poNumber: receipt.poNumber,
        manufacturer: known ? receipt.manufacturer : "other",
        otherManufacturer: known ? "" : receipt.manufacturer,
        receivedOn: isoToAu(receipt.receivedAt),
        job: receipt.job,
        receivedBy: receipt.receivedBy,
        notes: receipt.notes,
        lines: receipt.lines.map((line) => ({ key: line.id, partName: line.partName, partNumber: line.partNumber, qty: String(line.qty) })),
      });
    }
    setErrors({});
    setFormError("");
  }, [open, operator, receipt]);

  function patchLine(key: string, next: Partial<ServicePartDraft["lines"][number]>) {
    setDraft((current) => ({ ...current, lines: current.lines.map((line) => (line.key === key ? { ...line, ...next } : line)) }));
  }

  async function save() {
    const parsed = validateServiceDraft(draft);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setSaving(true);
    const saved = await saveServiceReceipt({ id: receipt?.id, ...parsed });
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    await onSaved();
  }

  const choices = [
    ...SERVICE_MANUFACTURERS.map((name) => ({ value: name, label: name })),
    { value: "other", label: "Other manufacturer" },
  ];

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={wide ? "w-[min(32rem,100%)] max-w-none sm:max-w-none" : "rounded-t-3xl"}>
        <SheetHeader>
          <SheetTitle>{receipt ? "Edit delivery" : "Add delivery"}</SheetTitle>
          <SheetDescription>Nothing is added to stock.</SheetDescription>
        </SheetHeader>
        <form className="grid max-h-[70vh] gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" data-testid="service-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <FormField label="PO number *" htmlFor="service-po" error={errors.poNumber}>
            <Input id="service-po" value={draft.poNumber} onChange={(event) => setDraft({ ...draft, poNumber: event.target.value })} placeholder="e.g. PO12345" data-testid="service-po" />
          </FormField>
          <FormField label="Manufacturer *" error={errors.manufacturer}>
            <OptionSelect label="Manufacturer" value={draft.manufacturer} onChange={(manufacturer) => setDraft({ ...draft, manufacturer })} options={choices} />
          </FormField>
          {draft.manufacturer === "other" ? (
            <FormField label="Manufacturer name" htmlFor="service-other">
              <Input id="service-other" value={draft.otherManufacturer} onChange={(event) => setDraft({ ...draft, otherManufacturer: event.target.value })} data-testid="service-other" />
            </FormField>
          ) : null}
          <FormField label="Received" htmlFor="service-date" error={errors.receivedOn}>
            <Input id="service-date" value={draft.receivedOn} onChange={(event) => setDraft({ ...draft, receivedOn: event.target.value })} placeholder="dd/mm/yyyy" data-testid="service-date" />
          </FormField>
          <FormField label="Job" htmlFor="service-job">
            <Input id="service-job" value={draft.job} onChange={(event) => setDraft({ ...draft, job: event.target.value })} placeholder="e.g. JB11899 - 15 Davis Avenue" data-testid="service-job" />
          </FormField>
          <FormField label="Received by">
            <EmployeeNameSelect id="service-by" label="Received by" value={draft.receivedBy} onChange={(receivedBy) => setDraft({ ...draft, receivedBy })} employees={employees} allowEmpty />
          </FormField>
          <div className="grid gap-2" data-testid="service-lines">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Parts</p>
              <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-[#12609e]" onClick={() => setDraft({ ...draft, lines: [...draft.lines, emptyLine()] })} data-testid="service-add-line">
                <Plus className="size-4" /> Add line
              </button>
            </div>
            {errors.lines ? <p className="text-sm text-destructive">{errors.lines}</p> : null}
            {draft.lines.map((line, index) => (
              <div key={line.key} className="grid gap-2 rounded-2xl bg-[#f3f6f8] p-3" data-testid="service-line">
                <FormField label={`Part ${index + 1}`} htmlFor={`part-name-${line.key}`}>
                  <Input id={`part-name-${line.key}`} value={line.partName} onChange={(event) => patchLine(line.key, { partName: event.target.value })} placeholder="Part name" />
                </FormField>
                <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-2">
                  <Input value={line.partNumber} onChange={(event) => patchLine(line.key, { partNumber: event.target.value })} placeholder="Part number" aria-label={`Part number ${index + 1}`} />
                  <Input value={line.qty} onChange={(event) => patchLine(line.key, { qty: event.target.value })} inputMode="numeric" aria-label={`Quantity ${index + 1}`} />
                  <button type="button" className="grid size-11 place-items-center text-[#9f221c]" aria-label={`Remove part ${index + 1}`} onClick={() => setDraft({ ...draft, lines: draft.lines.filter((item) => item.key !== line.key) })}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <FormField label="Notes" htmlFor="service-notes">
            <Textarea id="service-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} className="min-h-16" />
          </FormField>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-12 flex-1 bg-white" onClick={onClose}>Cancel</Button>
            <Button type="submit" className="h-12 flex-1" disabled={saving} data-testid="service-save">{saving ? "Saving…" : "Save delivery"}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
