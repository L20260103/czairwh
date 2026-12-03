import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Mail } from "lucide-react";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { EmptyState, FormField, PageHeader } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { StickySearch } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatMelbourneTime } from "@/lib/format";
import { defaultOperatorName, supplierName } from "@/lib/inventory/catalog";
import { createId } from "@/lib/inventory/inventory";
import {
  compareOrders,
  draftFromOrder,
  emptySupplierOrderDraft,
  isOverdue,
  statusLabel,
  validateSupplierOrder,
  type SupplierOrder,
  type SupplierOrderDraft,
  type SupplierOrderErrors,
  type SupplierOrderStatus,
} from "@/lib/inventory/supplierOrders";
import { insertSupplierOrder, listSupplierOrders, patchSupplierOrder } from "@/lib/inventory/supplierOrdersRemote";
import type { Employee } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

type Filter = "awaiting_reply" | "confirmed" | "delivered" | "all";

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

export function OrdersPage() {
  const { state } = useInventory();
  const params = useSearchParams();
  const wide = useWideScreen();
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("awaiting_reply");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<SupplierOrder | null>(null);

  async function reload() {
    const loaded = await listSupplierOrders();
    if (!loaded.ok) {
      setError(loaded.error);
      return;
    }
    setError("");
    setOrders(loaded.orders);
  }

  useEffect(() => {
    void reload();
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders
      .filter((order) => filter === "all" || order.status === filter)
      .filter((order) => {
        if (!needle) return true;
        const supplier = supplierName(state.suppliers, order.supplierId);
        return [order.poNumber, order.job, order.siteAddress, order.items, order.supplierEmail, supplier].join(" ").toLowerCase().includes(needle);
      })
      .slice()
      .sort(compareOrders);
  }, [filter, orders, query, state.suppliers]);

  const selected = orders.find((order) => order.id === params.get("id")) ?? null;

  async function setStatus(order: SupplierOrder, status: SupplierOrderStatus) {
    const saved = await patchSupplierOrder(order.id, {
      status,
      confirmedAt: status === "confirmed" ? order.confirmedAt || new Date().toISOString() : order.confirmedAt,
    });
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    await reload();
  }

  async function chase(order: SupplierOrder) {
    const saved = await patchSupplierOrder(order.id, {
      chaseCount: order.chaseCount + 1,
      lastChasedAt: new Date().toISOString(),
    });
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    await reload();
  }

  if (selected) {
    return (
      <OrderDetail
        order={selected}
        supplier={supplierName(state.suppliers, selected.supplierId)}
        onBack={() => {
          window.location.hash = "#/orders";
        }}
        onEdit={() => {
          setEditing(selected);
          setFormOpen(true);
        }}
        onStatus={(status) => void setStatus(selected, status)}
        onChase={() => void chase(selected)}
      />
    );
  }

  return (
    <div data-testid="supplier-orders">
      <PageHeader title="Orders">Supplier orders to follow up. Nothing is added to stock.</PageHeader>
      <StickySearch
        search={
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search PO or job"
              aria-label="Search orders"
              data-testid="order-search"
              className="h-11 w-full min-w-0"
            />
            <Button type="button" className="h-11" onClick={() => { setEditing(null); setFormOpen(true); }} data-testid="order-new">
              New order
            </Button>
          </div>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ["awaiting_reply", "Awaiting reply"],
            ["confirmed", "Confirmed"],
            ["delivered", "Delivered"],
            ["all", "All"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={cn("oui-chip", filter === id && "oui-chip-on")} onClick={() => setFilter(id)} data-testid={`order-filter-${id}`}>
            {label}
          </button>
        ))}
      </div>
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      {rows.length === 0 ? (
        <EmptyState title={query.trim() ? "Nothing matches" : "No orders in this list"} />
      ) : (
        <div>
          {rows.map((order) => {
            const late = isOverdue(order);
            const supplier = order.supplierId ? supplierName(state.suppliers, order.supplierId) : order.supplierEmail;
            const meta = [supplier, order.job ? `Job ${order.job}` : "", `Reply ${formatMelbourneTime(order.replyBy)}`].filter(Boolean).join(" · ");
            return (
              <div key={order.id} className={cn("oui-common flex-wrap", late && "rounded-none bg-[#ffe4df]")} data-testid="order-row" data-po={order.poNumber} data-overdue={late ? "true" : "false"}>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => {
                    window.location.hash = `#/orders?id=${encodeURIComponent(order.id)}`;
                  }}
                >
                  <span className="oui-move-icon" aria-hidden>
                    <Mail className="size-4" strokeWidth={1.75} />
                  </span>
                  <span className="oui-common-name min-w-0">
                    <span className="oui-name-2">{order.poNumber}</span>
                    <span className="oui-last block whitespace-normal">{meta}</span>
                  </span>
                  <span className={cn("oui-last shrink-0 whitespace-nowrap", late && "font-semibold text-[#9f221c]")}>{late ? "Overdue" : statusLabel(order.status)}</span>
                  <ChevronRight className="size-4 shrink-0 text-[#8e8e93]" aria-hidden />
                </button>
                <OrderActions order={order} onStatus={(status) => void setStatus(order, status)} />
              </div>
            );
          })}
        </div>
      )}
      <OrderForm
        open={formOpen}
        wide={wide}
        order={editing}
        suppliers={state.suppliers.map((supplier) => ({ id: supplier.id, name: supplier.name }))}
        employees={state.employees}
        operator={defaultOperatorName(state.employees) || state.lastOperator}
        onClose={() => setFormOpen(false)}
        onSaved={async () => {
          setFormOpen(false);
          await reload();
        }}
      />
    </div>
  );
}

function OrderActions({ order, onStatus }: { order: SupplierOrder; onStatus: (status: SupplierOrderStatus) => void }) {
  if (order.status === "delivered" || order.status === "cancelled") return null;
  return (
    <span className="flex w-full flex-wrap gap-2 pl-9">
      {order.status === "awaiting_reply" ? (
        <button type="button" className="text-sm font-semibold text-[#12609e]" onClick={() => onStatus("confirmed")} data-testid="order-confirm">
          Mark confirmed
        </button>
      ) : null}
      <button type="button" className="text-sm font-semibold text-[#12609e]" onClick={() => onStatus("delivered")} data-testid="order-deliver">
        Mark delivered
      </button>
      <button type="button" className="text-sm font-semibold text-[#9f221c]" onClick={() => onStatus("cancelled")} data-testid="order-cancel">
        Cancel
      </button>
    </span>
  );
}

function OrderDetail({
  order,
  supplier,
  onBack,
  onEdit,
  onStatus,
  onChase,
}: {
  order: SupplierOrder;
  supplier: string;
  onBack: () => void;
  onEdit: () => void;
  onStatus: (status: SupplierOrderStatus) => void;
  onChase: () => void;
}) {
  const late = isOverdue(order);
  return (
    <div data-testid="order-detail">
      <button type="button" className="mb-3 text-sm font-semibold text-[#12609e]" onClick={onBack}>
        All orders
      </button>
      <PageHeader title={order.poNumber}>{late ? "Overdue. Still waiting for a reply." : statusLabel(order.status)}</PageHeader>
      <dl className="grid gap-2 text-sm">
        <div><dt className="text-[#8e8e93]">Supplier</dt><dd>{supplier || order.supplierEmail || "No supplier"}</dd></div>
        <div><dt className="text-[#8e8e93]">Job</dt><dd>{order.job || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Site</dt><dd>{order.siteAddress || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Items</dt><dd className="whitespace-pre-wrap">{order.items || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Ordered</dt><dd>{formatMelbourneTime(order.orderedAt)}</dd></div>
        <div><dt className="text-[#8e8e93]">Required delivery</dt><dd>{order.requiredDeliveryAt ? formatMelbourneTime(order.requiredDeliveryAt) : "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Deliver to</dt><dd>{order.deliveryAddress || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Reply by</dt><dd>{formatMelbourneTime(order.replyBy)}</dd></div>
        <div><dt className="text-[#8e8e93]">Reply</dt><dd className="whitespace-pre-wrap">{order.supplierReplyNote || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Notes</dt><dd className="whitespace-pre-wrap">{order.notes || "—"}</dd></div>
        <div><dt className="text-[#8e8e93]">Recorded by</dt><dd>{order.createdBy || "—"}</dd></div>
      </dl>
      <section className="mt-4" data-testid="order-chase">
        <h2 className="text-sm font-semibold">Chase history</h2>
        <p className="mt-1 text-sm text-[#3d4d5c]">
          {order.chaseCount === 0
            ? "Not chased yet."
            : `Chased ${order.chaseCount} ${order.chaseCount === 1 ? "time" : "times"}. Last chased ${formatMelbourneTime(order.lastChasedAt)}.`}
        </p>
      </section>
      <div className="mt-4 flex flex-wrap gap-2">
        {order.status === "awaiting_reply" || order.status === "confirmed" ? (
          <Button type="button" variant="outline" className="h-11 bg-white" onClick={onChase} data-testid="order-chase-now">
            Record a chase
          </Button>
        ) : null}
        <OrderActions order={order} onStatus={onStatus} />
        <Button type="button" variant="outline" className="h-11 bg-white" onClick={onEdit} data-testid="order-edit">
          Edit
        </Button>
      </div>
    </div>
  );
}

function OrderForm({
  open,
  wide,
  order,
  suppliers,
  employees,
  operator,
  onClose,
  onSaved,
}: {
  open: boolean;
  wide: boolean;
  order: SupplierOrder | null;
  suppliers: { id: string; name: string }[];
  employees: Employee[];
  operator: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<SupplierOrderDraft>(() => (order ? draftFromOrder(order) : emptySupplierOrderDraft(operator)));
  const [errors, setErrors] = useState<SupplierOrderErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(order ? draftFromOrder(order) : emptySupplierOrderDraft(operator));
    setErrors({});
    setFormError("");
  }, [open, order, operator]);

  function patch(next: Partial<SupplierOrderDraft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function save() {
    const parsed = validateSupplierOrder(draft);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setSaving(true);
    setFormError("");
    const saved = order
      ? await patchSupplierOrder(order.id, parsed.value)
      : await insertSupplierOrder({ ...parsed.value, id: createId() });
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
          <SheetTitle>{order ? "Edit order" : "New order"}</SheetTitle>
          <SheetDescription>Nothing is added to stock.</SheetDescription>
        </SheetHeader>
        <form
          className="grid max-h-[70vh] gap-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          data-testid="order-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormField label="PO number *" htmlFor="order-po" error={errors.poNumber}>
            <Input id="order-po" value={draft.poNumber} onChange={(event) => patch({ poNumber: event.target.value })} placeholder="e.g. PO12345" data-testid="order-po" />
          </FormField>
          <FormField label="Supplier">
            <OptionSelect
              label="Supplier"
              value={draft.supplierId}
              onChange={(supplierId) => patch({ supplierId })}
              options={[{ value: "", label: "No supplier" }, ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
            />
          </FormField>
          <FormField label="Supplier email" htmlFor="order-email" error={errors.supplierEmail}>
            <Input id="order-email" value={draft.supplierEmail} onChange={(event) => patch({ supplierEmail: event.target.value })} placeholder="name@supplier.com" data-testid="order-email" />
          </FormField>
          <FormField label="Job *" htmlFor="order-job" error={errors.job}>
            <Input id="order-job" value={draft.job} onChange={(event) => patch({ job: event.target.value })} placeholder="e.g. JB11899" data-testid="order-job" />
          </FormField>
          <FormField label="Site address" htmlFor="order-site">
            <Input id="order-site" value={draft.siteAddress} onChange={(event) => patch({ siteAddress: event.target.value })} placeholder="e.g. 15 Davis Avenue" data-testid="order-site" />
          </FormField>
          <FormField label="Items" htmlFor="order-items">
            <Textarea id="order-items" value={draft.items} onChange={(event) => patch({ items: event.target.value })} placeholder="What was ordered" className="min-h-20" data-testid="order-items" />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="Ordered" htmlFor="order-ordered-on" error={errors.orderedOn}>
              <Input id="order-ordered-on" value={draft.orderedOn} onChange={(event) => patch({ orderedOn: event.target.value })} placeholder="dd/mm/yyyy" data-testid="order-ordered-on" />
            </FormField>
            <FormField label="Time" htmlFor="order-ordered-time">
              <Input id="order-ordered-time" value={draft.orderedTime} onChange={(event) => patch({ orderedTime: event.target.value })} placeholder="HH:mm" data-testid="order-ordered-time" />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="Required delivery" htmlFor="order-required-on" error={errors.requiredOn}>
              <Input id="order-required-on" value={draft.requiredOn} onChange={(event) => patch({ requiredOn: event.target.value })} placeholder="dd/mm/yyyy" data-testid="order-required-on" />
            </FormField>
            <FormField label="Time" htmlFor="order-required-time">
              <Input id="order-required-time" value={draft.requiredTime} onChange={(event) => patch({ requiredTime: event.target.value })} placeholder="HH:mm" data-testid="order-required-time" />
            </FormField>
          </div>
          <FormField label="Delivery address" htmlFor="order-delivery">
            <Input id="order-delivery" value={draft.deliveryAddress} onChange={(event) => patch({ deliveryAddress: event.target.value })} data-testid="order-delivery" />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="Reply by *" htmlFor="order-reply-on" error={errors.replyOn}>
              <Input id="order-reply-on" value={draft.replyOn} onChange={(event) => patch({ replyOn: event.target.value })} placeholder="dd/mm/yyyy" data-testid="order-reply-on" />
            </FormField>
            <FormField label="Time" htmlFor="order-reply-time">
              <Input id="order-reply-time" value={draft.replyTime} onChange={(event) => patch({ replyTime: event.target.value })} placeholder="HH:mm" data-testid="order-reply-time" />
            </FormField>
          </div>
          <FormField label="Supplier reply" htmlFor="order-reply-note">
            <Textarea id="order-reply-note" value={draft.supplierReplyNote} onChange={(event) => patch({ supplierReplyNote: event.target.value })} className="min-h-16" data-testid="order-reply-note" />
          </FormField>
          <FormField label="Notes" htmlFor="order-notes">
            <Textarea id="order-notes" value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} className="min-h-16" data-testid="order-notes" />
          </FormField>
          <FormField label="Recorded by" error={errors.createdBy}>
            <EmployeeNameSelect id="order-by" label="Recorded by" value={draft.createdBy} onChange={(createdBy) => patch({ createdBy })} employees={employees} />
          </FormField>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-12 flex-1 bg-white" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="h-12 flex-1" disabled={saving} data-testid="order-save">
              {saving ? "Saving…" : "Save order"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
