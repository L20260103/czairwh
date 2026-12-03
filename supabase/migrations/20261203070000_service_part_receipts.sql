-- Spare parts received from manufacturers for warranty and service work.
-- These rows are not warehouse stock. No sample rows are inserted.

create table if not exists public.service_part_receipts (
  id uuid primary key default gen_random_uuid(),
  po_number text not null,
  manufacturer text not null,
  received_at date not null default ((now() at time zone 'Australia/Melbourne')::date),
  job text not null default '',
  received_by text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  constraint service_part_receipts_po_len check (char_length(btrim(po_number)) between 1 and 40),
  constraint service_part_receipts_manufacturer_len check (char_length(btrim(manufacturer)) between 1 and 80),
  constraint service_part_receipts_job_len check (char_length(job) <= 160),
  constraint service_part_receipts_received_by_len check (char_length(received_by) <= 40),
  constraint service_part_receipts_notes_len check (char_length(notes) <= 500)
);

create table if not exists public.service_part_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null,
  part_name text not null,
  part_number text not null default '',
  qty integer not null default 1,
  constraint service_part_lines_receipt_id_fkey
    foreign key (receipt_id) references public.service_part_receipts (id) on delete cascade,
  constraint service_part_lines_name_len check (char_length(btrim(part_name)) between 1 and 120),
  constraint service_part_lines_number_len check (char_length(part_number) <= 80),
  constraint service_part_lines_qty_range check (qty between 1 and 9999)
);

comment on table public.service_part_receipts is
  'A delivery of manufacturer spare parts. Not warehouse stock.';

create index if not exists service_part_receipts_received_idx on public.service_part_receipts (received_at desc);
create index if not exists service_part_lines_receipt_idx on public.service_part_lines (receipt_id);

alter table public.service_part_receipts enable row level security;
alter table public.service_part_lines enable row level security;

grant select, insert, update, delete on table public.service_part_receipts to anon, authenticated;
grant select, insert, update, delete on table public.service_part_lines to anon, authenticated;

drop policy if exists service_part_receipts_select_open on public.service_part_receipts;
drop policy if exists service_part_receipts_insert_open on public.service_part_receipts;
drop policy if exists service_part_receipts_update_open on public.service_part_receipts;
drop policy if exists service_part_receipts_delete_open on public.service_part_receipts;
drop policy if exists service_part_lines_select_open on public.service_part_lines;
drop policy if exists service_part_lines_insert_open on public.service_part_lines;
drop policy if exists service_part_lines_update_open on public.service_part_lines;
drop policy if exists service_part_lines_delete_open on public.service_part_lines;

create policy service_part_receipts_select_open on public.service_part_receipts for select to anon, authenticated using (true);
create policy service_part_receipts_insert_open on public.service_part_receipts for insert to anon, authenticated with check (true);
create policy service_part_receipts_update_open on public.service_part_receipts for update to anon, authenticated using (true) with check (true);
create policy service_part_receipts_delete_open on public.service_part_receipts for delete to anon, authenticated using (true);
create policy service_part_lines_select_open on public.service_part_lines for select to anon, authenticated using (true);
create policy service_part_lines_insert_open on public.service_part_lines for insert to anon, authenticated with check (true);
create policy service_part_lines_update_open on public.service_part_lines for update to anon, authenticated using (true) with check (true);
create policy service_part_lines_delete_open on public.service_part_lines for delete to anon, authenticated using (true);
