-- Supplier orders to chase. Nothing is added to stock, and no sample rows are inserted.

create table if not exists public.supplier_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text not null,
  supplier_id uuid,
  supplier_email text not null default '',
  job text not null default '',
  site_address text not null default '',
  items text not null default '',
  ordered_at timestamptz not null default now(),
  required_delivery_at timestamptz,
  delivery_address text not null default '',
  reply_by timestamptz not null default (
    (date_trunc('day', now() at time zone 'Australia/Melbourne') + interval '1 day' + interval '9 hours')
    at time zone 'Australia/Melbourne'
  ),
  status text not null default 'awaiting_reply',
  confirmed_at timestamptz,
  last_chased_at timestamptz,
  chase_count integer not null default 0,
  supplier_reply_note text not null default '',
  notes text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint supplier_orders_supplier_id_fkey
    foreign key (supplier_id) references public.suppliers (id) on delete set null,
  constraint supplier_orders_po_len check (char_length(btrim(po_number)) between 1 and 40),
  constraint supplier_orders_email_len check (char_length(supplier_email) <= 120),
  constraint supplier_orders_job_len check (char_length(job) <= 80),
  constraint supplier_orders_site_len check (char_length(site_address) <= 160),
  constraint supplier_orders_items_len check (char_length(items) <= 2000),
  constraint supplier_orders_delivery_len check (char_length(delivery_address) <= 160),
  constraint supplier_orders_status_known check (status in ('awaiting_reply', 'confirmed', 'delivered', 'cancelled')),
  constraint supplier_orders_chase_count check (chase_count >= 0 and chase_count <= 9999),
  constraint supplier_orders_reply_note_len check (char_length(supplier_reply_note) <= 500),
  constraint supplier_orders_notes_len check (char_length(notes) <= 500),
  constraint supplier_orders_created_by_len check (char_length(created_by) <= 40)
);

comment on table public.supplier_orders is
  'A supplier order to follow up. Not stock, and not a purchase-order receipt.';

create index if not exists supplier_orders_reply_idx on public.supplier_orders (reply_by);
create index if not exists supplier_orders_status_idx on public.supplier_orders (status, reply_by);

alter table public.supplier_orders enable row level security;

grant select, insert, update, delete on table public.supplier_orders to anon, authenticated;

drop policy if exists supplier_orders_select_open on public.supplier_orders;
drop policy if exists supplier_orders_insert_open on public.supplier_orders;
drop policy if exists supplier_orders_update_open on public.supplier_orders;
drop policy if exists supplier_orders_delete_open on public.supplier_orders;

create policy supplier_orders_select_open on public.supplier_orders for select to anon, authenticated using (true);
create policy supplier_orders_insert_open on public.supplier_orders for insert to anon, authenticated with check (true);
create policy supplier_orders_update_open on public.supplier_orders for update to anon, authenticated using (true) with check (true);
create policy supplier_orders_delete_open on public.supplier_orders for delete to anon, authenticated using (true);

alter table public.supplier_orders replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'supplier_orders'
  ) then
    alter publication supabase_realtime add table public.supplier_orders;
  end if;
end $$;
