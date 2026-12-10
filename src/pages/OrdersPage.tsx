import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import { EmployeeNameSelect } from "@/components/EmployeeNameSelect";
import { InitialsAvatar } from "@/components/InitialsAvatar";
import { OrderSegments } from "@/components/OrderSegments";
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
  chaseCardLine,
  chaseSummary,
  compareOrders,
  draftFromOrder,
  emptySupplierOrderDraft,
  formatOrderDue,
  isDeliveryOverdue,
  isDueSoon,
  isReplyLate,
  orderDueAt,
  orderMatchesFilter,
  statusLabel,
  validateSupplierOrder,
  type OrderListFilter,
  type SupplierOrder,
  type SupplierOrderDraft,
  type SupplierOrderErrors,
  type SupplierOrderStatus,
} from "@/lib/inventory/supplierOrders";
import { insertSupplierOrder, listSupplierOrders, patchSupplierOrder } from "@/lib/inventory/supplierOrdersRemote";
import type { Employee } from "@/lib/inventory/types";
import { useSearchParams } from "@/lib/router";
import { ReceiptsPage } from "@/pages/ReceiptsPage";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

type PendingAction = "" | "chase" | "status";

const CHASE_COOLDOWN_MS = 1600;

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
  const params = useSearchParams();
  const tab = params.get("tab") === "receipts" ? "receipts" : "sent";
  return (
    <div data-testid="orders-hub">
      <PageHeader title="Orders" />
      <p data-testid="orders-subtitle" className="mb-3 h-6 truncate text-sm leading-6 text-muted-foreground">
        {tab === "receipts" ? "Goods that have arrived. Stock unchanged." : "Orders we sent"}
      </p>
      <OrderSegments tab={tab} />
      {tab === "receipts" ? <ReceiptsPage embedded /> : <OrdersSent />}
    </div>
  );
}

function OrdersSent() {
  const { state } = useInventory();
  const params = useSearchParams();
  const wide = useWideScreen();
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<OrderListFilter>("awaiting_reply");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<SupplierOrder | null>(null);
  const [pending, setPending] = useState<PendingAction>("");
  const [chaseSaved, setChaseSaved] = useState(false);
  const ordersRef = useRef(orders);
  const pendingRef = useRef(false);
  const chaseLockedUntil = useRef(0);
  const chaseTimer = useRef(0);
  ordersRef.current = orders;

  useEffect(() => () => window.clearTimeout(chaseTimer.current), []);

  async function reload() {
    const loaded = await listSupplierOrders();
    if (!loaded.ok) {
      setError(loaded.error);
      return;
    }
    setError("");
    ordersRef.current = loaded.orders;
    setOrders(loaded.orders);
  }

  useEffect(() => {
    void reload();
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders
      .filter((order) => orderMatchesFilter(order, filter))
      .filter((order) => {
        if (!needle) return true;
        const supplier = supplierName(state.suppliers, order.supplierId);
        return [order.poNumber, order.job, order.siteAddress, order.deliveryAddress, order.items, order.supplierEmail, order.createdBy, supplier].join(" ").toLowerCase().includes(needle);
      })
      .slice()
      .sort(compareOrders);
  }, [filter, orders, query, state.suppliers]);

  const selected = orders.find((order) => order.id === params.get("id")) ?? null;

  async function setStatus(order: SupplierOrder, status: SupplierOrderStatus) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending("status");
    setError("");
    try {
      const saved = await patchSupplierOrder(order.id, {
        status,
        confirmedAt: status === "confirmed" ? order.confirmedAt || new Date().toISOString() : order.confirmedAt,
      });
      if (!saved.ok) {
        setError(saved.error);
        toast.error(saved.error);
        return;
      }
      await reload();
    } finally {
      pendingRef.current = false;
      setPending("");
    }
  }

  function releaseChaseLock() {
    window.clearTimeout(chaseTimer.current);
    const remaining = chaseLockedUntil.current - Date.now();
    if (remaining <= 0) {
      if (!pendingRef.current) setPending("");
      setChaseSaved(false);
      return;
    }
    chaseTimer.current = window.setTimeout(() => {
      chaseLockedUntil.current = 0;
      if (!pendingRef.current) setPending("");
      setChaseSaved(false);
    }, remaining);
  }

  async function chase(order: SupplierOrder) {
    if (pendingRef.current || Date.now() < chaseLockedUntil.current) return;
    pendingRef.current = true;
    chaseLockedUntil.current = Date.now() + CHASE_COOLDOWN_MS;
    setPending("chase");
    setChaseSaved(false);
    setError("");
    try {
      const current = ordersRef.current.find((item) => item.id === order.id) ?? order;
      const saved = await patchSupplierOrder(order.id, {
        chaseCount: current.chaseCount + 1,
        lastChasedAt: new Date().toISOString(),
      });
      if (!saved.ok) {
        chaseLockedUntil.current = 0;
        setError(saved.error);
        toast.error(saved.error);
        return;
      }
      setChaseSaved(true);
      toast.success("Chase recorded");
      await reload();
    } finally {
      pendingRef.current = false;
      releaseChaseLock();
    }
  }

  const form = (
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
  );

  if (selected) {
    return (
      <>
        <OrderDetail
          order={selected}
          supplier={supplierName(state.suppliers, selected.supplierId)}
          onBack={() => {
            window.location.hash = "#/orders?tab=sent";
          }}
          onEdit={() => {
            setEditing(selected);
            setFormOpen(true);
          }}
          onStatus={(status) => void setStatus(selected, status)}
        onChase={() => void chase(selected)}
        pending={pending}
        chaseSaved={chaseSaved}
        error={error}
        />
        {form}
      </>
    );
  }

  const groups = groupOrders(rows);

  return (
    <div data-testid="supplier-orders">
      <StickySearch
        search={
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search PO, supplier, or item"
              aria-label="Search orders"
              data-testid="order-search"
              className="history-field h-12 w-full min-w-0"
            />
            <Button type="button" className="h-12 rounded-2xl px-4" onClick={() => { setEditing(null); setFormOpen(true); }} data-testid="order-new">
              New order
            </Button>
          </div>
        }
      />
      <div className="order-filters mb-4" data-testid="order-filters">
        {(
          [
            ["awaiting_reply", "Awaiting reply"],
            ["chased", "Chased"],
            ["confirmed", "Confirmed"],
            ["partial", "Partial"],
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
        <div className="grid gap-6">
          {groups.map((group) => (
            <section key={group.label} className="grid gap-3">
              <h2 className="text-xs font-semibold tracking-[0.08em] text-[#8e8e93] uppercase">{group.label}</h2>
              <div className="grid gap-3 min-[1100px]:grid-cols-2">
                {group.orders.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    supplier={order.supplierId ? supplierName(state.suppliers, order.supplierId) : order.supplierEmail}
                    onOpen={() => {
                      window.location.hash = `#/orders?tab=sent&id=${encodeURIComponent(order.id)}`;
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {form}
    </div>
  );
}

function byDue(a: SupplierOrder, b: SupplierOrder): number {
  return new Date(orderDueAt(a)).getTime() - new Date(orderDueAt(b)).getTime();
}

function groupOrders(rows: SupplierOrder[], now = new Date()): { label: string; orders: SupplierOrder[] }[] {
  const overdue = rows.filter((order) => isDeliveryOverdue(order, now)).sort(byDue);
  const taken = new Set(overdue.map((order) => order.id));
  const dueSoon = rows.filter((order) => !taken.has(order.id) && isDueSoon(order, now)).sort(byDue);
  for (const order of dueSoon) taken.add(order.id);
  const rest = rows.filter((order) => !taken.has(order.id));
  const buckets: { label: string; orders: SupplierOrder[] }[] = [
    { label: "Overdue", orders: overdue },
    { label: "Due soon", orders: dueSoon },
    { label: "Awaiting reply", orders: rest.filter((order) => order.status === "awaiting_reply").sort(byDue) },
    { label: "Confirmed", orders: rest.filter((order) => order.status === "confirmed").sort(byDue) },
    { label: "Partial", orders: rest.filter((order) => order.status === "partial").sort(byDue) },
    { label: "Delivered", orders: rest.filter((order) => order.status === "delivered") },
    { label: "Cancelled", orders: rest.filter((order) => order.status === "cancelled") },
  ];
  return buckets.filter((group) => group.orders.length > 0);
}


function deliverWhere(order: SupplierOrder): string {
  return order.deliveryAddress.trim() || order.siteAddress.trim() || "No delivery address";
}

function StatusChips({ order }: { order: SupplierOrder }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={cn("order-status", `order-status-${order.status}`)} data-testid="order-status">
        {statusLabel(order.status)}
      </span>
      {isDeliveryOverdue(order) ? <span className="order-status order-status-overdue" data-testid="order-overdue">Overdue</span> : null}
      {isReplyLate(order) ? <span className="order-status order-status-reply-late" data-testid="order-reply-late">Reply late</span> : null}
    </span>
  );
}

function OrderActions({
  order,
  onStatus,
  onChase,
  pending,
  chaseSaved,
}: {
  order: SupplierOrder;
  onStatus: (status: SupplierOrderStatus) => void;
  onChase?: () => void;
  pending: PendingAction;
  chaseSaved: boolean;
}) {
  if (order.status === "delivered" || order.status === "cancelled") return null;
  const locked = pending !== "";
  const openForPartial = order.status === "awaiting_reply" || order.status === "confirmed";
  return (
    <>
      {order.status === "awaiting_reply" ? (
        <Button type="button" className="h-11 rounded-full px-4" disabled={locked} onClick={onStatus.bind(null, "confirmed")} data-testid="order-confirm">
          Mark confirmed
        </Button>
      ) : null}
      {openForPartial ? (
        <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-4" disabled={locked} onClick={onStatus.bind(null, "partial")} data-testid="order-partial">
          Mark partial
        </Button>
      ) : null}
      <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-4" disabled={locked} onClick={onStatus.bind(null, "delivered")} data-testid="order-deliver">
        Mark delivered
      </Button>
      {onChase ? (
        <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-4" disabled={locked} onClick={onChase} data-testid="order-chase-now">
          {pending === "chase" ? (chaseSaved ? "Chase recorded" : "Recording…") : "Record a chase"}
        </Button>
      ) : null}
      <Button type="button" variant="destructive" className="h-11 rounded-full px-4" disabled={locked} onClick={onStatus.bind(null, "cancelled")} data-testid="order-cancel">
        Cancel
      </Button>
    </>
  );
}

function OrderCard({
  order,
  supplier,
  onOpen,
}: {
  order: SupplierOrder;
  supplier: string;
  onOpen: () => void;
}) {
  const name = supplier || order.supplierEmail || "No supplier";
  const chased = chaseCardLine(order);
  return (
    <button
      type="button"
      className="order-card flex w-full items-start gap-3 rounded-[22px] bg-white p-4 text-left shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]"
      data-testid="order-row"
      data-po={order.poNumber}
      data-overdue={isDeliveryOverdue(order) ? "true" : "false"}
      data-reply-late={isReplyLate(order) ? "true" : "false"}
      onClick={onOpen}
    >
      <InitialsAvatar name={name} testId="order-avatar" />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="text-[17px] leading-tight font-semibold tracking-tight text-[#1c1c1e]">{order.poNumber}</span>
          <span className="shrink-0 text-right text-sm font-medium text-[#636366]" data-testid="order-due">
            Due {formatOrderDue(orderDueAt(order))}
          </span>
        </span>
        <span className="mt-1 block text-[15px] font-medium text-[#1c1c1e]">{name}</span>
        <span className="mt-1 block text-sm leading-5 text-[#636366]" data-testid="order-where">{deliverWhere(order)}</span>
        <span className="order-items mt-2 block text-sm leading-5 text-[#1c1c1e]" data-testid="order-items">{order.items || "No items recorded"}</span>
        <span className="mt-2 block text-sm text-[#636366]" data-testid="order-by">{order.createdBy ? `Ordered by ${order.createdBy}` : "Ordered by unknown"}</span>
        {chased ? <span className="mt-2 block text-sm leading-5 text-[#636366]" data-testid="order-chase-line">{chased}</span> : null}
        <span className="mt-3 flex items-center justify-between gap-2">
          <StatusChips order={order} />
          <ChevronRight className="size-5 shrink-0 text-[#8e8e93]" aria-hidden />
        </span>
      </span>
    </button>
  );
}

function OrderDetail({
  order,
  supplier,
  onBack,
  onEdit,
  onStatus,
  onChase,
  pending,
  chaseSaved,
  error,
}: {
  order: SupplierOrder;
  supplier: string;
  onBack: () => void;
  onEdit: () => void;
  onStatus: (status: SupplierOrderStatus) => void;
  onChase: () => void;
  pending: PendingAction;
  chaseSaved: boolean;
  error: string;
}) {
  const [more, setMore] = useState(false);
  const name = supplier || order.supplierEmail || "No supplier";
  return (
    <div data-testid="order-detail" className="mx-auto grid w-full max-w-2xl gap-4 max-md:pb-48">
      <Button type="button" variant="outline" className="h-11 w-fit rounded-full bg-white px-3" onClick={onBack}>
        <ChevronLeft className="size-4" />
        Orders
      </Button>
      <article className="order-card rounded-[22px] bg-white p-5 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)]">
        <div className="flex items-start gap-3">
          <InitialsAvatar name={name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] leading-none font-bold tracking-tight text-[#1c1c1e]">{order.poNumber}</h1>
            <p className="mt-1 text-sm font-medium text-[#636366]" data-testid="order-due">
              Due {formatOrderDue(orderDueAt(order))}
            </p>
            <p className="mt-2 text-[17px] font-semibold text-[#1c1c1e]">{name}</p>
            <div className="mt-3">
              <StatusChips order={order} />
            </div>
          </div>
        </div>
        <p className="mt-4 text-sm leading-5 font-medium text-[#1c1c1e]" data-testid="order-chase" aria-live="polite">
          {chaseSummary(order)}
        </p>
        <dl className="mt-5 grid gap-4">
          <div>
            <dt className="text-xs font-semibold tracking-[0.08em] text-[#8e8e93] uppercase">Delivered where</dt>
            <dd className="mt-1 text-[15px] leading-6 text-[#1c1c1e]" data-testid="order-where">{deliverWhere(order)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-[0.08em] text-[#8e8e93] uppercase">What was ordered</dt>
            <dd className="mt-1 text-[15px] leading-6 whitespace-pre-wrap text-[#1c1c1e]" data-testid="order-items">{order.items || "No items recorded"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-[0.08em] text-[#8e8e93] uppercase">Who ordered it</dt>
            <dd className="mt-1 text-[15px] leading-6 text-[#1c1c1e]" data-testid="order-by">{order.createdBy || "Unknown"}</dd>
          </div>
        </dl>
        <div className="mt-5 rounded-2xl bg-[#f3f6f8] px-4 py-3">
          <Button type="button" variant="outline" className="h-11 w-full rounded-full bg-white" aria-expanded={more} onClick={() => setMore((open) => !open)} data-testid="order-more">
            {more ? "Hide details" : "More details"}
          </Button>
          {more ? <dl className="mt-3 grid gap-3 text-sm">
            <div><dt className="text-[#8e8e93]">Job</dt><dd>{order.job || "—"}</dd></div>
            <div><dt className="text-[#8e8e93]">Ordered</dt><dd>{formatMelbourneTime(order.orderedAt)}</dd></div>
            <div><dt className="text-[#8e8e93]">Reply by</dt><dd>{formatMelbourneTime(order.replyBy)}</dd></div>
            <div><dt className="text-[#8e8e93]">Reply</dt><dd className="whitespace-pre-wrap">{order.supplierReplyNote || "—"}</dd></div>
            <div><dt className="text-[#8e8e93]">Notes</dt><dd className="whitespace-pre-wrap">{order.notes || "—"}</dd></div>
          </dl> : null}
        </div>
        <div
          data-testid="order-action-bar"
          className="order-action-bar mt-5 flex flex-wrap gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-md:z-30 max-md:mt-0 max-md:border-t max-md:border-[#e6eef4] max-md:bg-[#f6f6f8] max-md:px-4 max-md:py-3 max-md:shadow-[0_-8px_24px_-18px_rgba(0,0,0,0.45)]"
        >
          {error ? (
            <p role="alert" className="basis-full text-sm text-destructive" data-testid="order-action-error">
              {error}
            </p>
          ) : null}
          <OrderActions order={order} onStatus={onStatus} onChase={onChase} pending={pending} chaseSaved={chaseSaved} />
          <Button type="button" variant="outline" className="h-11 rounded-full bg-white px-4" disabled={pending !== ""} onClick={onEdit} data-testid="order-edit">
            Edit
          </Button>
        </div>
      </article>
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
