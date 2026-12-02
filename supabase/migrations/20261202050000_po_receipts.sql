-- A purchase order was received. Nothing is added to stock, and nothing is issued to a job.
-- Rows copied from custom_receipts keep their id. A JB… job stays a job number.
-- Any other job text is the site address. The old note is the packing slip or invoice note.

create table if not exists public.po_receipts (
  id uuid primary key default gen_random_uuid(),
  po_number text not null,
  supplier_id uuid,
  job_number text not null default '',
  site_address text not null default '',
  received_on date not null default (timezone('Australia/Sydney', now()))::date,
  operator text not null,
  items text not null default '',
  slip_note text not null default '',
  photo_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_receipts_supplier_id_fkey
    foreign key (supplier_id) references public.suppliers (id) on delete restrict,
  constraint po_receipts_po_len check (char_length(btrim(po_number)) between 1 and 40),
  constraint po_receipts_job_len check (char_length(job_number) <= 80),
  constraint po_receipts_site_len check (char_length(site_address) <= 160),
  constraint po_receipts_operator_len check (char_length(btrim(operator)) between 1 and 40),
  constraint po_receipts_items_len check (char_length(items) <= 2000),
  constraint po_receipts_slip_len check (char_length(slip_note) <= 500),
  constraint po_receipts_photo_len check (char_length(photo_path) <= 240)
);

comment on table public.po_receipts is
  'A purchase order that arrived. Not a material, and not included in stock on hand.';

create unique index if not exists po_receipts_po_unique on public.po_receipts (lower(btrim(po_number)));
create index if not exists po_receipts_received_idx on public.po_receipts (received_on desc, created_at desc);
create index if not exists po_receipts_supplier_id_idx on public.po_receipts (supplier_id);

alter table public.po_receipts enable row level security;

grant select, insert, update, delete on table public.po_receipts to anon, authenticated;

drop policy if exists po_receipts_select_open on public.po_receipts;
drop policy if exists po_receipts_insert_open on public.po_receipts;
drop policy if exists po_receipts_update_open on public.po_receipts;
drop policy if exists po_receipts_delete_open on public.po_receipts;

create policy po_receipts_select_open on public.po_receipts for select to anon, authenticated using (true);
create policy po_receipts_insert_open on public.po_receipts for insert to anon, authenticated with check (true);
create policy po_receipts_update_open on public.po_receipts for update to anon, authenticated using (true) with check (true);
create policy po_receipts_delete_open on public.po_receipts for delete to anon, authenticated using (true);

alter table public.po_receipts replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'po_receipts'
  ) then
    alter publication supabase_realtime add table public.po_receipts;
  end if;
end $$;

insert into public.po_receipts (
  id, po_number, supplier_id, job_number, site_address, received_on, operator, items, slip_note, photo_path, created_at, updated_at
)
select
  id,
  btrim(po_number),
  supplier_id,
  case when btrim(job_text) ~* '^JB[0-9]' then btrim(job_text) else '' end,
  case when btrim(job_text) ~* '^JB[0-9]' then '' else btrim(job_text) end,
  received_on,
  operator,
  description,
  note,
  '',
  created_at,
  updated_at
from public.custom_receipts
on conflict (id) do nothing;

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'custom_receipts'
  ) then
    alter publication supabase_realtime drop table public.custom_receipts;
  end if;
end $$;

drop table if exists public.custom_receipts;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'packing-slips',
  'packing-slips',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists packing_slips_select_open on storage.objects;
drop policy if exists packing_slips_insert_open on storage.objects;
drop policy if exists packing_slips_update_open on storage.objects;
drop policy if exists packing_slips_delete_open on storage.objects;

create policy packing_slips_select_open on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'packing-slips');

create policy packing_slips_insert_open on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'packing-slips');

create policy packing_slips_update_open on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'packing-slips')
  with check (bucket_id = 'packing-slips');

create policy packing_slips_delete_open on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'packing-slips');
