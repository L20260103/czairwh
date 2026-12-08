-- Allow a supplier order to be only partly delivered. No existing rows are updated.

alter table public.supplier_orders drop constraint supplier_orders_status_known;

alter table public.supplier_orders
  add constraint supplier_orders_status_known
  check (status in ('awaiting_reply', 'confirmed', 'partial', 'delivered', 'cancelled'));
