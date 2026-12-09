import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyState, FormField, PageHeader } from "@/components/common";
import { MobileDisclosure } from "@/components/MobileDisclosure";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { personInitials } from "@/lib/avatars";
import { compareEmployees } from "@/lib/inventory/catalog";
import type { Employee, EmployeeErrors } from "@/lib/inventory/types";
import { useInventory } from "@/store/InventoryProvider";

/** 员工（#/employees）。操作人和领用人从在职名单里选。 */
export function EmployeesPage() {
  const { state, saveEmployee, setEmployeeActive } = useInventory();
  const rows = useMemo(() => state.employees.slice().sort(compareEmployees), [state.employees]);
  const activeCount = rows.filter((employee) => employee.active).length;
  const [name, setName] = useState("");
  const [addErrors, setAddErrors] = useState<EmployeeErrors>({});
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editErrors, setEditErrors] = useState<EmployeeErrors>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    setAdding(true);
    try {
      const result = await saveEmployee(name);
      if (!result.ok) {
        setAddErrors(result.errors);
        toast.error(result.errors.form ?? result.errors.name ?? "Could not add staff");
        return;
      }
      setName("");
      setAddErrors({});
      toast.success(`Added ${result.employee.name}`);
    } finally {
      setAdding(false);
    }
  }

  function startRename(employee: Employee) {
    setEditingId(employee.id);
    setDraft(employee.name);
    setEditErrors({});
  }

  async function handleRename(event: FormEvent<HTMLFormElement>, employee: Employee) {
    event.preventDefault();
    if (savingId) return;
    setSavingId(employee.id);
    try {
      const result = await saveEmployee(draft, employee.id);
      if (!result.ok) {
        setEditErrors(result.errors);
        toast.error(result.errors.form ?? result.errors.name ?? "Could not rename");
        return;
      }
      setEditingId(null);
      setEditErrors({});
      toast.success("Name updated");
    } finally {
      setSavingId(null);
    }
  }

  async function toggleActive(employee: Employee) {
    if (savingId) return;
    setSavingId(employee.id);
    try {
      const result = await setEmployeeActive(employee.id, !employee.active);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.employee.active ? `${result.employee.name} is active` : `${result.employee.name} is inactive`);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div>
      <PageHeader title="Employees" />
      <div className="max-w-2xl">
      <MobileDisclosure
        title="Add staff"
        forceOpen={!!(addErrors.name || addErrors.form)}
        desktopClassName="mb-4 rounded-xl bg-white p-4 ring-1 ring-foreground/10 sm:p-5"
      >
        <h2 className="mb-3 hidden text-sm font-semibold text-[#1c3144] lg:block">Add staff</h2>
        <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start" noValidate>
          <FormField label="Name" htmlFor="employee-name" error={addErrors.name ?? addErrors.form}>
            <Input
              id="employee-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder=""
              className="h-11"
              autoComplete="off"
              aria-invalid={!!(addErrors.name || addErrors.form)}
            />
          </FormField>
          <Button type="submit" className="h-11 sm:mt-7" disabled={adding}>
            {adding ? "Adding…" : "Add"}
          </Button>
        </form>
      </MobileDisclosure>

      <section className="rounded-xl bg-white p-4 ring-1 ring-foreground/10 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1c3144]">Staff list</h2>
          <p className="text-xs tabular-nums text-muted-foreground">
            Active {activeCount} · Inactive {rows.length - activeCount}
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No staff yet" />
          </div>
        ) : (
          <ul className="mt-3 grid gap-2" aria-label="Staff list">
            {rows.map((employee) => {
              const editing = editingId === employee.id;
              const busy = savingId === employee.id;
              return (
                <li key={employee.id} className="rounded-lg border border-[#e4ebf0] px-3 py-2.5" data-employee-row={employee.name}>
                  {editing ? (
                    <form onSubmit={(event) => void handleRename(event, employee)} className="grid gap-2" noValidate>
                      <FormField label="New name" htmlFor={`rename-${employee.id}`} error={editErrors.name ?? editErrors.form}>
                        <Input
                          id={`rename-${employee.id}`}
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          className="h-11"
                          autoComplete="off"
                          aria-invalid={!!(editErrors.name || editErrors.form)}
                        />
                      </FormField>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" className="h-10" disabled={busy}>
                          {busy ? "Saving…" : "Save"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 bg-white"
                          onClick={() => {
                            setEditingId(null);
                            setEditErrors({});
                          }}
                          disabled={busy}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#ececee] text-[13px] font-semibold text-[#1d1d1f]" aria-hidden>
                          {personInitials(employee.name)}
                        </span>
                        <div className="min-w-0">
                        <p className="font-semibold text-[#1d1d1f]">{employee.name}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="tabular-nums">Sort {employee.sortOrder}</span>
                          {employee.active ? (
                            <Badge variant="outline" className="border-[#c9e0d4] bg-[#f3faf6] text-[#1f7a4d]">
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Inactive</Badge>
                          )}
                        </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" className="h-10 bg-white" onClick={() => startRename(employee)} disabled={busy}>
                          Rename
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 bg-white"
                          onClick={() => void toggleActive(employee)}
                          disabled={busy}
                        >
                          {employee.active ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
