-- Custom-made job pieces. They are not materials and never change stock counts.
-- A purchase order number is required. Issue to a job is recorded on the same row.

create table if not exists public.custom_receipts (
  id uuid primary key default gen_random_uuid(),
  po_number text not null,
  supplier_id uuid not null,
  job_text text not null default '',
  description text not null,
  quantity numeric(7, 2) not null default 1,
  received_on date not null default (timezone('Australia/Sydney', now()))::date,
  operator text not null,
  note text not null default '',
  status text not null default 'in_warehouse',
  issued_on date,
  issued_job text not null default '',
  issued_to text not null default '',
  location text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_receipts_supplier_id_fkey
    foreign key (supplier_id) references public.suppliers (id) on delete restrict,
  constraint custom_receipts_po_len check (char_length(btrim(po_number)) between 1 and 40),
  constraint custom_receipts_job_len check (char_length(job_text) <= 120),
  constraint custom_receipts_description_len check (char_length(btrim(description)) between 1 and 240),
  constraint custom_receipts_quantity_range check (quantity > 0 and quantity <= 99999.99),
  constraint custom_receipts_operator_len check (char_length(btrim(operator)) between 1 and 40),
  constraint custom_receipts_note_len check (char_length(note) <= 200),
  constraint custom_receipts_location_len check (char_length(location) <= 40),
  constraint custom_receipts_status_known check (status in ('in_warehouse', 'issued')),
  constraint custom_receipts_issued_job_len check (char_length(issued_job) <= 120),
  constraint custom_receipts_issued_to_len check (char_length(issued_to) <= 40),
  constraint custom_receipts_status_fields check (
    (
      status = 'in_warehouse'
      and issued_on is null
      and btrim(issued_job) = ''
      and btrim(issued_to) = ''
    )
    or (
      status = 'issued'
      and issued_on is not null
      and char_length(btrim(issued_job)) between 1 and 120
      and char_length(btrim(issued_to)) between 1 and 40
    )
  )
);

comment on table public.custom_receipts is
  'Custom-made pieces received for a job. Not a material, and not included in stock on hand.';

create index if not exists custom_receipts_status_idx on public.custom_receipts (status, received_on desc);
create index if not exists custom_receipts_supplier_id_idx on public.custom_receipts (supplier_id);
create index if not exists custom_receipts_po_idx on public.custom_receipts (lower(po_number));

alter table public.custom_receipts enable row level security;

grant select, insert, update, delete on table public.custom_receipts to anon, authenticated;

drop policy if exists custom_receipts_select_open on public.custom_receipts;
drop policy if exists custom_receipts_insert_open on public.custom_receipts;
drop policy if exists custom_receipts_update_open on public.custom_receipts;
drop policy if exists custom_receipts_delete_open on public.custom_receipts;

create policy custom_receipts_select_open on public.custom_receipts for select to anon, authenticated using (true);
create policy custom_receipts_insert_open on public.custom_receipts for insert to anon, authenticated with check (true);
create policy custom_receipts_update_open on public.custom_receipts for update to anon, authenticated using (true) with check (true);
create policy custom_receipts_delete_open on public.custom_receipts for delete to anon, authenticated using (true);

alter table public.custom_receipts replica identity full;

alter publication supabase_realtime add table public.custom_receipts;
