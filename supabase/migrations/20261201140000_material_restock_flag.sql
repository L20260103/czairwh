-- Manual Low stock flag and one history row per restock.
-- Additive only. Existing material rows, stock, and movements are not rewritten.

alter table public.materials
  add column if not exists needs_restock boolean default false;

comment on column public.materials.needs_restock is
  'True while this product is on the Low stock list. History of each tick lives in restock_log.';

create table if not exists public.restock_log (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null,
  flagged_at timestamptz not null default now(),
  restocked_at timestamptz,
  constraint restock_log_material_id_fkey
    foreign key (material_id) references public.materials (id) on delete cascade
);

comment on table public.restock_log is
  'One row each time a product is flagged for restock. restocked_at is set when it is ticked off.';

create index if not exists restock_log_material_id_idx on public.restock_log (material_id, flagged_at desc);

create unique index if not exists restock_log_one_open_idx
  on public.restock_log (material_id)
  where restocked_at is null;

alter table public.restock_log enable row level security;

grant select, insert, update, delete on table public.restock_log to anon, authenticated;

drop policy if exists restock_log_select_open on public.restock_log;
drop policy if exists restock_log_insert_open on public.restock_log;
drop policy if exists restock_log_update_open on public.restock_log;
drop policy if exists restock_log_delete_open on public.restock_log;

create policy restock_log_select_open on public.restock_log for select to anon, authenticated using (true);
create policy restock_log_insert_open on public.restock_log for insert to anon, authenticated with check (true);
create policy restock_log_update_open on public.restock_log for update to anon, authenticated using (true) with check (true);
create policy restock_log_delete_open on public.restock_log for delete to anon, authenticated using (true);

alter table public.restock_log replica identity full;

alter publication supabase_realtime add table public.restock_log;
