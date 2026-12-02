import { useEffect, useMemo, useState } from "react";
import { Wrench } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { FormField, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { defaultOperatorName } from "@/lib/inventory/catalog";
import { createId } from "@/lib/inventory/inventory";
import {
  emptyToolCheckoutDraft,
  formatOutDuration,
  formatSydney,
  previousToolNames,
  sydneyDateKey,
  validateReturnTime,
  validateToolCheckout,
  type ToolCheckoutErrors,
} from "@/lib/inventory/toolCheckouts";
import { insertToolCheckout, returnToolCheckout } from "@/lib/inventory/remote";
import type { ToolCheckout } from "@/lib/inventory/types";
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

export function ToolsPage() {
  const { state, reload } = useInventory();
  const params = useSearchParams();
  const wide = useWideScreen();
  const [status, setStatus] = useState<"out" | "returned">(params.get("returned") === "1" ? "returned" : "out");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const openNew = params.get("new") === "1";
  const [formOpen, setFormOpen] = useState(openNew);
  const [seenNew, setSeenNew] = useState(openNew);
  if (openNew !== seenNew) {
    setSeenNew(openNew);
    if (openNew) setFormOpen(true);
  }
  const [returning, setReturning] = useState<ToolCheckout | null>(null);
  const [now, setNow] = useState(() => new Date());

  const rows = useMemo(() => {
    return state.toolCheckouts
      .filter((row) => (status === "out" ? !row.returnedAt : !!row.returnedAt))
      .filter((row) => !fromDate || sydneyDateKey(row.checkedOutAt) >= fromDate)
      .filter((row) => !toDate || sydneyDateKey(row.checkedOutAt) <= toDate)
      .sort((a, b) => b.checkedOutAt.localeCompare(a.checkedOutAt));
  }, [fromDate, state.toolCheckouts, status, toDate]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const mode = returning ? "return" : formOpen ? "form" : "list";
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
    console.info(`CZ_PAGE tools ${mode} ${rows.length} ${railNote}`);
  }, [formOpen, returning, rows.length]);

  const names = previousToolNames(state.toolCheckouts);

  return (
    <div data-testid="tool-checkouts">
      <PageHeader title="Tools">
        Sign a tool out to someone. It is not taken from stock.
      </PageHeader>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={cn("oui-chip", status === "out" && "oui-chip-on")} onClick={() => setStatus("out")}>
            Out
          </button>
          <button type="button" className={cn("oui-chip", status === "returned" && "oui-chip-on")} onClick={() => setStatus("returned")}>
            Returned
          </button>
          <Button type="button" className="ml-auto h-11" onClick={() => setFormOpen(true)} data-testid="tool-new">
            Check out tool
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <AuDateField label="From" value={fromDate} onChange={setFromDate} testId="tool-from" />
          <AuDateField label="To" value={toDate} onChange={setToDate} testId="tool-to" />
        </div>
        {rows.length === 0 ? (
          <div className="tool-card bg-white px-4 py-10 text-center ring-1 ring-[#e6eef4]">
            <Wrench className="mx-auto size-8 text-[#8aa0b0]" />
            <p className="mt-3 font-medium text-[#1c1c1e]">{status === "out" ? "Nothing is out" : "Nothing has been returned"}</p>
          </div>
        ) : (
          <ul className="log-board">
            {rows.map((row) => {
              const person = state.employees.find((employee) => employee.id === row.employeeId)?.name ?? "Missing person";
              const until = row.returnedAt ? new Date(row.returnedAt) : now;
              return (
                <li key={row.id} className="tool-card bg-white p-4 ring-1 ring-[#e6eef4]" data-testid="tool-row" data-tool={row.toolName}>
                  <p className="text-[20px] font-bold tracking-tight text-[#1c1c1e]">{row.toolName}</p>
                  <p className="mt-1 text-[15px] font-semibold text-[#12609e]">{person}</p>
                  <p className="mt-1 text-sm text-[#3d4d5c]">Taken {formatSydney(row.checkedOutAt)}</p>
                  <p className="mt-1 text-sm text-[#3d4d5c]">Out {formatOutDuration(row.checkedOutAt, until)}{row.returnedAt ? ` · Returned ${formatSydney(row.returnedAt)}` : ""}</p>
                  {row.job ? <p className="mt-1 text-[15px] font-semibold text-[#12609e]">Job {row.job}</p> : null}
                  {row.note ? <p className="mt-1 text-sm whitespace-pre-line text-[#3d4d5c]">{row.note}</p> : null}
                  <p className="mt-1 text-sm text-muted-foreground">Recorded by {row.operator}</p>
                  {row.returnedAt ? null : (
                    <button type="button" className="oui-tonal mt-3" onClick={() => setReturning(row)} data-testid="tool-return">
                      Mark returned
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <CheckoutSheet
        open={formOpen}
        wide={wide}
        names={names}
        employees={state.employees}
        operator={defaultOperatorName(state.employees) || state.lastOperator}
        onClose={() => setFormOpen(false)}
        onSaved={async () => {
          setFormOpen(false);
          await reload();
        }}
      />
      {returning ? (
        <ReturnSheet
          checkout={returning}
          wide={wide}
          who={state.employees.find((employee) => employee.id === returning.employeeId)?.name ?? "Missing person"}
          onClose={() => setReturning(null)}
          onSaved={async () => {
            setReturning(null);
            await reload();
          }}
        />
      ) : null}
    </div>
  );
}

function AuDateField({ label, value, onChange, testId }: { label: string; value: string; onChange: (iso: string) => void; testId: string }) {
  const shown = value ? value.split("-").reverse().join("/") : "";
  const [text, setText] = useState(shown);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(shown);
  }
  return (
    <label className="grid gap-1 text-xs font-medium text-[#52616c]">
      {label}
      <Input
        value={text}
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        aria-label={label}
        data-testid={testId}
        className="receipt-field h-11 w-36"
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (!next.trim()) onChange("");
          else {
            const iso = auToIso(next);
            if (iso) onChange(iso);
          }
        }}
      />
    </label>
  );
}

function CheckoutSheet({
  open,
  wide,
  names,
  employees,
  operator,
  onClose,
  onSaved,
}: {
  open: boolean;
  wide: boolean;
  names: string[];
  employees: { id: string; name: string; active: boolean; sortOrder: number; createdAt: string }[];
  operator: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => emptyToolCheckoutDraft(operator));
  const [errors, setErrors] = useState<ToolCheckoutErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(emptyToolCheckoutDraft(operator));
    setErrors({});
    setFormError("");
    const timer = window.setTimeout(() => document.getElementById("tool-name")?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open, operator]);

  async function save() {
    const parsed = validateToolCheckout(draft);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setSaving(true);
    setFormError("");
    const saved = await insertToolCheckout({ ...parsed.value, id: createId() });
    setSaving(false);
    if (!saved.ok) {
      setFormError(saved.error);
      return;
    }
    await onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={wide ? "w-[min(32rem,100%)] max-w-none sm:max-w-none" : "rounded-t-3xl"}>
        <SheetHeader>
          <SheetTitle>Check out a tool</SheetTitle>
          <SheetDescription>It is not taken from stock.</SheetDescription>
        </SheetHeader>
        <form
          className="receipt-form grid gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          data-testid="tool-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormField label="Tool *" htmlFor="tool-name" error={errors.toolName}>
            <Input id="tool-name" list="tool-names" value={draft.toolName} onChange={(event) => setDraft((current) => ({ ...current, toolName: event.target.value }))} placeholder="e.g. Scissor lift" aria-required data-testid="tool-name" />
            <datalist id="tool-names">
              {names.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </FormField>
          <FormField label="Who has it *" error={errors.employeeId}>
            <EmployeeNameSelect id="tool-person" label="Who has it" value={employees.find((employee) => employee.id === draft.employeeId)?.name ?? ""} onChange={(name) => {
              const match = employees.find((employee) => employee.name === name);
              setDraft((current) => ({ ...current, employeeId: match?.id ?? "" }));
            }} employees={employees} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" htmlFor="tool-date" error={errors.date}>
              <Input id="tool-date" value={draft.date} inputMode="numeric" placeholder="dd/mm/yyyy" data-testid="tool-date" onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))} />
            </FormField>
            <FormField label="Time" htmlFor="tool-time" error={errors.time}>
              <Input id="tool-time" value={draft.time} inputMode="numeric" placeholder="HH:mm" data-testid="tool-time" onChange={(event) => setDraft((current) => ({ ...current, time: event.target.value }))} />
            </FormField>
          </div>
          <FormField label="Job (optional)" htmlFor="tool-job" error={errors.job}>
            <Input id="tool-job" value={draft.job} placeholder="e.g. JB12345" data-testid="tool-job" onChange={(event) => setDraft((current) => ({ ...current, job: event.target.value }))} />
          </FormField>
          <FormField label="Note (optional)" htmlFor="tool-note" error={errors.note}>
            <Textarea id="tool-note" value={draft.note} className="min-h-20" onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))} />
          </FormField>
          <FormField label="Recorded by" error={errors.operator}>
            <EmployeeNameSelect id="tool-operator" label="Recorded by" value={draft.operator} onChange={(operator) => setDraft((current) => ({ ...current, operator }))} employees={employees} />
          </FormField>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="outline" className="h-12 flex-1 bg-white" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="h-12 flex-1" disabled={saving} data-testid="tool-save">
              {saving ? "Saving…" : "Save checkout"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function ReturnSheet({
  checkout,
  wide,
  who,
  onClose,
  onSaved,
}: {
  checkout: ToolCheckout;
  wide: boolean;
  who: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const start = emptyToolCheckoutDraft("", new Date());
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const parsed = validateReturnTime(date, time, checkout.checkedOutAt);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    const saved = await returnToolCheckout(checkout.id, parsed.returnedAt);
    setSaving(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    await onSaved();
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={wide ? "w-[min(32rem,100%)] max-w-none sm:max-w-none" : "rounded-t-3xl"}>
        <SheetHeader>
          <SheetTitle>Mark returned</SheetTitle>
          <SheetDescription>{checkout.toolName} · {who}</SheetDescription>
        </SheetHeader>
        <form
          className="receipt-form grid gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          data-testid="tool-return-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" htmlFor="return-date">
              <Input id="return-date" value={date} inputMode="numeric" placeholder="dd/mm/yyyy" data-testid="return-date" onChange={(event) => setDate(event.target.value)} />
            </FormField>
            <FormField label="Time" htmlFor="return-time">
              <Input id="return-time" value={time} inputMode="numeric" placeholder="HH:mm" data-testid="return-time" onChange={(event) => setTime(event.target.value)} />
            </FormField>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="outline" className="h-12 flex-1 bg-white" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="h-12 flex-1" disabled={saving} data-testid="return-save">
              {saving ? "Saving…" : "Mark returned"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
