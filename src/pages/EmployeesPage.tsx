import { useMemo, useState, type FormEvent } from "react";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, FormField, PageHeader } from "@/components/common";
import { MobileDisclosure } from "@/components/MobileDisclosure";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
      <PageHeader title="Employees" subtitle={`Active ${activeCount} · Inactive ${rows.length - activeCount}`} />
      <div className="max-w-2xl">
      <MobileDisclosure
        title="Add staff"
        forceOpen={!!(addErrors.name || addErrors.form)}
        desktopClassName="mb-4 rounded-2xl bg-white p-4 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] sm:p-5"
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

      <section className="rounded-2xl bg-white px-2 py-2 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] sm:px-2">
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
          <ul className="mt-1" aria-label="Staff list">
            {rows.map((employee) => {
              const editing = editingId === employee.id;
              const busy = savingId === employee.id;
              return (
                <li key={employee.id} className="border-t border-black/6 px-2 py-2.5 first:border-t-0" data-employee-row={employee.name}>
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
                    <div className="grid grid-cols-[36px_minmax(0,1fr)_auto_36px] items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-[#ececee] text-[13px] font-semibold text-[#1d1d1f]" aria-hidden>
                        {personInitials(employee.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">{employee.name}</p>
                        <p className="text-[12px] text-[#86868b] tabular-nums">Sort {employee.sortOrder}</p>
                      </div>
                      {employee.active ? (
                        <span className="inline-flex h-[22px] items-center rounded-full bg-[#e7f7ee] px-2 text-[12px] font-semibold text-[#1d7a38]">Active</span>
                      ) : (
                        <span className="inline-flex h-[22px] items-center rounded-full bg-black/5 px-2 text-[12px] font-semibold text-[#6e6e73]">Inactive</span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button type="button" variant="ghost" size="icon" className="size-9 rounded-full" aria-label={`Actions for ${employee.name}`} disabled={busy} />}
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem onClick={() => startRename(employee)}>Rename</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void toggleActive(employee)}>
                            {employee.active ? "Deactivate" : "Activate"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
